import hashlib
import logging
import re
import smtplib
import subprocess
from datetime import timedelta
from pathlib import Path, PurePosixPath

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from inventory.models import DeviceCapability, ExternalIdentifier

from .integrations import OxidizedError
from .models import (
    BackupAttempt,
    BackupRun,
    BackupSettings,
    ConfigVersion,
)


class BackupWorkflowError(Exception):
    """Regla de negocio incumplida durante un flujo de respaldo."""


logger = logging.getLogger(__name__)
_GIT_COMMIT_RE = re.compile(r"^[0-9a-fA-F]{40,64}$")
_MAX_CONFIG_BYTES = 2 * 1024 * 1024


def get_config_version_content(version):
    if version.source == ConfigVersion.Source.DEMO or version.device.is_demo:
        hostname = version.device.hostname or version.device.name
        return f"Configuración simulada para {hostname}"
    if version.source != ConfigVersion.Source.OXIDIZED:
        raise BackupWorkflowError(
            "El contenido de esta importación manual no está disponible en SIGRED."
        )

    repository_path = getattr(settings, "OXIDIZED_GIT_REPO_PATH", "")
    if not repository_path:
        raise BackupWorkflowError(
            "Configura OXIDIZED_GIT_REPO_PATH para consultar el historial de Oxidized."
        )
    if not _GIT_COMMIT_RE.fullmatch(version.external_ref):
        raise BackupWorkflowError(
            "La versión no contiene una referencia de commit Git válida."
        )

    try:
        identifier = ExternalIdentifier.objects.get(
            device=version.device,
            system=ExternalIdentifier.ExternalSystem.OXIDIZED,
            is_active=True,
        )
    except ExternalIdentifier.DoesNotExist as error:
        raise BackupWorkflowError(
            "El dispositivo no tiene un identificador Oxidized activo."
        ) from error
    except ExternalIdentifier.MultipleObjectsReturned as error:
        raise BackupWorkflowError(
            "El dispositivo tiene varios identificadores Oxidized activos."
        ) from error

    node_path = identifier.external_id
    path = PurePosixPath(node_path)
    if (
        not node_path
        or "\\" in node_path
        or path.is_absolute()
        or not path.parts
        or any(part in {"", ".", ".."} for part in path.parts)
    ):
        raise BackupWorkflowError(
            "El identificador Oxidized no es una ruta válida dentro del repositorio."
        )

    repository = Path(repository_path).expanduser()
    try:
        result = subprocess.run(
            [
                "git",
                "--literal-pathspecs",
                "-C",
                str(repository),
                "show",
                "--format=",
                "--no-ext-diff",
                "--no-renames",
                f"{version.external_ref}:{path.as_posix()}",
            ],
            capture_output=True,
            timeout=10,
            check=False,
        )
    except (FileNotFoundError, OSError, subprocess.TimeoutExpired) as error:
        logger.warning("No se pudo leer el historial Git de Oxidized: %s", error)
        raise BackupWorkflowError(
            "No fue posible leer el repositorio Git de Oxidized."
        ) from error

    if result.returncode:
        logger.info(
            "No se encontró la versión Git solicitada (commit %s, nodo %s).",
            version.external_ref,
            node_path,
        )
        raise BackupWorkflowError(
            "No se encontró el archivo del dispositivo en ese commit de Oxidized."
        )
    if len(result.stdout) > _MAX_CONFIG_BYTES:
        raise BackupWorkflowError(
            "La configuración supera el límite de lectura permitido (2 MiB)."
        )
    try:
        return result.stdout.decode("utf-8")
    except UnicodeDecodeError as error:
        raise BackupWorkflowError(
            "El contenido histórico no es texto UTF-8 legible."
        ) from error


def calculate_run_status(attempt_statuses):
    statuses = list(attempt_statuses)
    if not statuses:
        return BackupRun.Status.FAILED
    if all(status == BackupAttempt.Status.SUCCESS for status in statuses):
        return BackupRun.Status.SUCCESS
    if any(
        status in {BackupAttempt.Status.PENDING, BackupAttempt.Status.RUNNING}
        for status in statuses
    ):
        return BackupRun.Status.RUNNING
    if all(
        status in {BackupAttempt.Status.FAILED, BackupAttempt.Status.SKIPPED}
        for status in statuses
    ):
        return BackupRun.Status.FAILED
    return BackupRun.Status.PARTIAL


@transaction.atomic
def create_backup_run(
    policy,
    triggered_by,
    trigger_type=BackupRun.TriggerType.MANUAL,
    simulation=False,
):
    if not simulation and not policy.is_active:
        raise BackupWorkflowError("La política de respaldo está inactiva.")

    assignments_query = policy.device_assignments.select_related("device")
    assignments = list(assignments_query.filter(enabled=True))
    if not assignments:
        raise BackupWorkflowError("La política no tiene dispositivos habilitados.")

    prepared_devices = []
    for assignment in assignments:
        device = assignment.device
        if simulation:
            if not device.is_demo:
                raise BackupWorkflowError(
                    "La simulación solo puede utilizar dispositivos de demostración."
                )
            node_ref = f"demo:{device.asset_code or device.pk}"
        else:
            _validate_device_for_oxidized(device)
            node_ref = ExternalIdentifier.objects.get(
                device=device,
                system=ExternalIdentifier.ExternalSystem.OXIDIZED,
                is_active=True,
            ).external_id
        prepared_devices.append((device, node_ref))

    run = BackupRun.objects.create(
        policy=policy,
        triggered_by=triggered_by,
        trigger_type=trigger_type,
        status=BackupRun.Status.PENDING,
        summary="Simulación pendiente." if simulation else "En espera de Oxidized.",
    )
    BackupAttempt.objects.bulk_create(
        [
            BackupAttempt(
                run=run,
                device=device,
                status=BackupAttempt.Status.PENDING,
                attempt_number=1,
                oxidized_node_ref=node_ref,
            )
            for device, node_ref in prepared_devices
        ]
    )
    return run


def queue_backup_run(run, client):
    if run.status != BackupRun.Status.PENDING:
        raise BackupWorkflowError("Solo se puede enviar una ejecución pendiente.")

    run.status = BackupRun.Status.RUNNING
    run.started_at = timezone.now()
    run.summary = "Solicitudes enviadas a la cola de Oxidized."
    run.save(update_fields=["status", "started_at", "summary"])

    for attempt in run.attempts.filter(status=BackupAttempt.Status.PENDING):
        attempt.status = BackupAttempt.Status.RUNNING
        attempt.started_at = timezone.now()
        attempt.save(update_fields=["status", "started_at"])
        try:
            client.queue_node(attempt.oxidized_node_ref)
        except OxidizedError as error:
            attempt.status = BackupAttempt.Status.FAILED
            attempt.finished_at = timezone.now()
            attempt.error_code = "oxidized_request_failed"
            attempt.error_message = str(error)
            attempt.save(
                update_fields=[
                    "status",
                    "finished_at",
                    "error_code",
                    "error_message",
                ]
            )

    _refresh_run_status(run)
    if run.attempts.filter(status=BackupAttempt.Status.FAILED).exists():
        transaction.on_commit(lambda: send_backup_failure_alert(run))
    return run


def send_backup_failure_alert(run):
    failed_attempts = list(
        run.attempts.filter(status=BackupAttempt.Status.FAILED)
        .select_related("device")
    )
    if not failed_attempts:
        return False

    recipient = BackupSettings.objects.filter(key="global").values_list(
        "failure_notification_email",
        flat=True,
    ).first()
    if not recipient:
        return False
    if not settings.SIGRED_EMAIL_ENABLED:
        logger.warning(
            "No se envió alerta de respaldo %s: SMTP no está configurado.",
            run.pk,
        )
        return False

    finished_at = timezone.localtime(run.finished_at or timezone.now())
    device_errors = "\n".join(
        (
            f"- {attempt.device.name} (intento {attempt.attempt_number}): "
            f"{attempt.error_code or 'error'}: {attempt.error_message}"
        )
        for attempt in failed_attempts
    )
    message = (
        "Se registraron fallos en una ejecución de respaldo de SIGRED.\n\n"
        f"Política: {run.policy.name}\n"
        f"Ejecución: {run.pk}\n"
        f"Fecha: {finished_at.strftime('%Y-%m-%d %H:%M:%S %Z')}\n"
        f"Estado: {run.get_status_display()}\n\n"
        f"Dispositivos con error:\n{device_errors}\n"
    )
    try:
        sent = send_mail(
            f"SIGRED: Fallo en respaldo - {run.policy.name}",
            message,
            settings.DEFAULT_FROM_EMAIL,
            [recipient],
            fail_silently=False,
        )
    except (OSError, smtplib.SMTPException, ValueError):
        logger.exception(
            "No se pudo enviar la alerta de correo para la ejecución %s.",
            run.pk,
        )
        _mark_backup_alert_delivery_failed(run)
        return False

    if sent != 1:
        logger.error(
            "El backend de correo no confirmó la alerta para la ejecución %s.",
            run.pk,
        )
        _mark_backup_alert_delivery_failed(run)
        return False
    return True


def _mark_backup_alert_delivery_failed(run):
    run.summary = (
        f"{run.summary} La alerta por correo no pudo enviarse; "
        "revisa la configuración SMTP y los logs."
    ).strip()
    run.save(update_fields=["summary"])


@transaction.atomic
def simulate_backup_run(run):
    if run.status != BackupRun.Status.PENDING:
        raise BackupWorkflowError("Solo se puede simular una ejecución pendiente.")

    attempts = list(run.attempts.select_related("device"))
    if not attempts or any(not attempt.device.is_demo for attempt in attempts):
        raise BackupWorkflowError(
            "La simulación requiere intentos asociados únicamente a dispositivos demo."
        )

    started_at = timezone.now()
    run.status = BackupRun.Status.RUNNING
    run.started_at = started_at
    run.save(update_fields=["status", "started_at"])
    retention_settings = BackupSettings.objects.get_or_create(key="global")[0]

    for attempt in attempts:
        content_description = (
            "Configuración simulada para "
            f"{attempt.device.hostname or attempt.device.name}"
        )
        external_ref = f"demo:run-{run.pk}:device-{attempt.device_id}"
        checksum = hashlib.sha256(content_description.encode("utf-8")).hexdigest()
        collected_at = timezone.now()
        ConfigVersion.objects.update_or_create(
            device=attempt.device,
            source=ConfigVersion.Source.DEMO,
            external_ref=external_ref,
            defaults={
                "collected_at": collected_at,
                "checksum": checksum,
                "size_bytes": len(content_description.encode("utf-8")),
                "created_by": run.triggered_by,
                "notes": (
                    "Versión ficticia generada para probar el flujo; no contiene "
                    "una configuración real."
                ),
            },
        )
        enforce_config_version_retention(
            device_id=attempt.device_id,
            settings_record=retention_settings,
        )
        attempt.status = BackupAttempt.Status.SUCCESS
        attempt.started_at = started_at
        attempt.finished_at = collected_at
        attempt.oxidized_version_ref = external_ref
        attempt.error_code = ""
        attempt.error_message = ""
        attempt.save(
            update_fields=[
                "status",
                "started_at",
                "finished_at",
                "oxidized_version_ref",
                "error_code",
                "error_message",
            ]
        )

    run.status = BackupRun.Status.SUCCESS
    run.finished_at = timezone.now()
    run.summary = (
        "Simulación exitosa. No se contactó a Oxidized ni a dispositivos reales."
    )
    run.save(update_fields=["status", "finished_at", "summary"])
    return run


def enforce_config_version_retention(device_id=None, settings_record=None):
    settings_record = settings_record or BackupSettings.objects.get_or_create(
        key="global"
    )[0]
    versions = ConfigVersion.objects.all()
    if device_id is not None:
        versions = versions.filter(device_id=device_id)

    cutoff = timezone.now() - timedelta(days=settings_record.retention_days)
    versions.filter(collected_at__lt=cutoff).delete()

    device_ids = (
        [device_id]
        if device_id is not None
        else versions.values_list("device_id", flat=True).distinct()
    )
    for current_device_id in device_ids:
        excess_ids = list(
            versions.filter(device_id=current_device_id)
            .order_by("-collected_at", "-pk")
            .values_list("pk", flat=True)[settings_record.retention_max_versions :]
        )
        if excess_ids:
            versions.filter(pk__in=excess_ids).delete()


def _validate_device_for_oxidized(device):
    if device.is_demo:
        raise BackupWorkflowError(
            "Un dispositivo de demostración no puede enviarse a Oxidized."
        )

    supports_backup = DeviceCapability.objects.filter(
        device=device,
        capability=DeviceCapability.Capability.OXIDIZED_BACKUP,
        status=DeviceCapability.SupportStatus.SUPPORTED,
    ).exists()
    if not supports_backup:
        raise BackupWorkflowError(
            f"{device} no tiene respaldo Oxidized confirmado como soportado."
        )

    identifiers = ExternalIdentifier.objects.filter(
        device=device,
        system=ExternalIdentifier.ExternalSystem.OXIDIZED,
        is_active=True,
    )
    if identifiers.count() != 1:
        raise BackupWorkflowError(
            f"{device} debe tener exactamente un identificador Oxidized activo."
        )


def _refresh_run_status(run):
    status = calculate_run_status(run.attempts.values_list("status", flat=True))
    run.status = status
    update_fields = ["status"]
    if status in {
        BackupRun.Status.SUCCESS,
        BackupRun.Status.PARTIAL,
        BackupRun.Status.FAILED,
    }:
        run.finished_at = timezone.now()
        update_fields.append("finished_at")
    run.save(update_fields=update_fields)
