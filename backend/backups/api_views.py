import difflib

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from inventory.models import Device

from .models import (
    BackupPolicy,
    BackupRun,
    ConfigComparison,
    ConfigVersion,
    RestorePlan,
)
from .serializers import BackupPolicySerializer
from .services import (
    BackupWorkflowError,
    create_backup_run,
    get_config_version_content,
    queue_backup_run,
    simulate_backup_run,
)
from .integrations import OxidizedClient


def _serialize_policy(policy):
    assignments = list(
        policy.device_assignments.select_related("device")
        .order_by("device__name")
    )
    schedules = list(policy.schedules.all())
    enabled_devices = [item for item in assignments if item.enabled]
    return {
        "id": policy.pk,
        "name": policy.name,
        "description": policy.description,
        "is_active": policy.is_active,
        "default_retry_count": policy.default_retry_count,
        "default_timeout_seconds": policy.default_timeout_seconds,
        "assignment_count": len(enabled_devices),
        "run_count": policy.runs.count(),
        "device_ids": [item.device_id for item in enabled_devices],
        "devices": [
            {
                "id": item.device_id,
                "name": item.device.name,
                "is_demo": item.device.is_demo,
                "enabled": item.enabled,
            }
            for item in assignments
        ],
        "is_demo": bool(enabled_devices) and all(
            item.device.is_demo for item in enabled_devices
        ),
        "has_demo_devices": any(item.device.is_demo for item in enabled_devices),
        "schedules": [
            {
                "id": schedule.pk,
                "frequency": schedule.frequency,
                "cron_expression": schedule.cron_expression,
                "timezone": schedule.timezone,
                "next_run_at": (
                    schedule.next_run_at.isoformat()
                    if schedule.next_run_at
                    else None
                ),
                "is_active": schedule.is_active,
            }
            for schedule in schedules
        ],
    }


def _serialize_run(run):
    attempts = list(run.attempts.select_related("device").all())
    return {
        "id": run.pk,
        "policy_id": run.policy_id,
        "policy_name": run.policy.name,
        "status": run.status,
        "trigger_type": run.trigger_type,
        "summary": run.summary,
        "created_at": run.created_at.isoformat(),
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "finished_at": run.finished_at.isoformat() if run.finished_at else None,
        "is_demo": bool(attempts) and all(
            attempt.device.is_demo for attempt in attempts
        ),
        "attempts": [
            {
                "id": attempt.pk,
                "device_id": attempt.device_id,
                "device_name": attempt.device.name,
                "is_demo": attempt.device.is_demo,
                "status": attempt.status,
                "attempt_number": attempt.attempt_number,
                "started_at": (
                    attempt.started_at.isoformat() if attempt.started_at else None
                ),
                "finished_at": (
                    attempt.finished_at.isoformat() if attempt.finished_at else None
                ),
                "error_code": attempt.error_code,
                "error_message": attempt.error_message,
                "oxidized_node_ref": attempt.oxidized_node_ref,
                "oxidized_version_ref": attempt.oxidized_version_ref,
            }
            for attempt in attempts
        ],
    }


def _serialize_config_version(version):
    return {
        "id": version.pk,
        "device_id": version.device_id,
        "device_name": version.device.name,
        "device_is_demo": version.device.is_demo,
        "source": version.source,
        "external_ref": version.external_ref,
        "collected_at": version.collected_at.isoformat(),
        "checksum": version.checksum,
        "size_bytes": version.size_bytes,
        "notes": version.notes,
        "is_demo": version.source == ConfigVersion.Source.DEMO
        or version.device.is_demo,
    }


def _serialize_recovery_plan(plan):
    return {
        "id": plan.pk,
        "device_id": plan.device_id,
        "device_name": plan.device.name,
        "is_demo": plan.device.is_demo
        or plan.config_version.source == ConfigVersion.Source.DEMO,
        "config_version_id": plan.config_version_id,
        "config_version_ref": plan.config_version.external_ref,
        "reason": plan.reason,
        "status": plan.status,
        "requested_by": plan.requested_by.get_username(),
        "approved_by": (
            plan.approved_by.get_username() if plan.approved_by_id else None
        ),
        "created_at": plan.created_at.isoformat(),
        "approved_at": plan.approved_at.isoformat() if plan.approved_at else None,
        "executed_at": plan.executed_at.isoformat() if plan.executed_at else None,
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def policy_list(request):
    if request.method == "GET":
        if not request.user.has_perm("backups.view_backuppolicy"):
            return Response(
                {"detail": "No tienes permiso para consultar políticas."},
                status=status.HTTP_403_FORBIDDEN,
            )
        policies = (
            BackupPolicy.objects.prefetch_related(
                "device_assignments__device",
                "schedules",
            )
            .order_by("name")
        )
        return Response({"policies": [_serialize_policy(item) for item in policies]})

    if not request.user.has_perm("backups.add_backuppolicy"):
        return Response(
            {"detail": "No tienes permiso para crear políticas."},
            status=status.HTTP_403_FORBIDDEN,
        )
    serializer = BackupPolicySerializer(
        data=request.data,
        context={"request": request},
    )
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    try:
        policy = serializer.save()
    except serializers.ValidationError as error:
        return Response(error.detail, status=status.HTTP_400_BAD_REQUEST)
    except (DjangoValidationError, ValueError) as error:
        detail = (
            error.message_dict
            if isinstance(error, DjangoValidationError)
            else str(error)
        )
        return Response({"detail": detail}, status=status.HTTP_400_BAD_REQUEST)
    return Response(
        {"policy": _serialize_policy(policy)},
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def policy_detail(request, policy_id):
    if request.method == "GET":
        if not request.user.has_perm("backups.view_backuppolicy"):
            return Response(
                {"detail": "No tienes permiso para consultar políticas."},
                status=status.HTTP_403_FORBIDDEN,
            )
    elif not request.user.has_perm("backups.change_backuppolicy"):
        return Response(
            {"detail": "No tienes permiso para modificar políticas."},
            status=status.HTTP_403_FORBIDDEN,
        )

    policy = get_object_or_404(
        BackupPolicy.objects.prefetch_related(
            "device_assignments__device",
            "schedules",
        ),
        pk=policy_id,
    )
    if request.method == "GET":
        return Response({"policy": _serialize_policy(policy)})

    serializer = BackupPolicySerializer(
        policy,
        data=request.data,
        partial=True,
        context={"request": request},
    )
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    try:
        policy = serializer.save()
    except serializers.ValidationError as error:
        return Response(error.detail, status=status.HTTP_400_BAD_REQUEST)
    except (DjangoValidationError, ValueError) as error:
        detail = (
            error.message_dict
            if isinstance(error, DjangoValidationError)
            else str(error)
        )
        return Response({"detail": detail}, status=status.HTTP_400_BAD_REQUEST)
    return Response({"policy": _serialize_policy(policy)})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def backup_device_options(request):
    if not request.user.has_perm("backups.view_backuppolicy"):
        return Response(
            {"detail": "No tienes permiso para consultar dispositivos de respaldo."},
            status=status.HTTP_403_FORBIDDEN,
        )
    devices = Device.objects.order_by("name").values(
        "id",
        "name",
        "hostname",
        "status",
        "is_demo",
    )
    return Response({"devices": list(devices)})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def backup_run_list(request):
    if not request.user.has_perm("backups.view_backuprun"):
        return Response(
            {"detail": "No tienes permiso para consultar ejecuciones."},
            status=status.HTTP_403_FORBIDDEN,
        )
    try:
        limit = int(request.query_params.get("limit", "100"))
    except ValueError:
        return Response(
            {"limit": "El límite debe ser un número entero."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    limit = max(1, min(limit, 200))
    runs = (
        BackupRun.objects.select_related("policy")
        .prefetch_related("attempts__device")
        .order_by("-created_at")[:limit]
    )
    return Response({"runs": [_serialize_run(run) for run in runs]})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def config_version_list(request):
    if not request.user.has_perm("backups.view_configversion"):
        return Response(
            {"detail": "No tienes permiso para consultar versiones."},
            status=status.HTTP_403_FORBIDDEN,
        )
    versions = ConfigVersion.objects.select_related("device").all()
    device_id = request.query_params.get("device_id")
    if device_id:
        try:
            versions = versions.filter(device_id=int(device_id))
        except ValueError:
            return Response(
                {"device_id": "Debe ser un identificador numérico."},
                status=status.HTTP_400_BAD_REQUEST,
            )
    try:
        limit = int(request.query_params.get("limit", "200"))
    except ValueError:
        return Response(
            {"limit": "El límite debe ser un número entero."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    limit = max(1, min(limit, 500))
    return Response(
        {
            "versions": [
                _serialize_config_version(version)
                for version in versions.order_by("-collected_at", "-pk")[:limit]
            ]
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def config_version_content(request, version_id):
    if not request.user.has_perm("backups.view_configversion"):
        return Response(
            {"detail": "No tienes permiso para consultar versiones."},
            status=status.HTTP_403_FORBIDDEN,
        )
    version = get_object_or_404(
        ConfigVersion.objects.select_related("device"),
        pk=version_id,
    )
    try:
        content = get_config_version_content(version)
    except BackupWorkflowError as error:
        return Response(
            {"detail": str(error)},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    return Response(
        {
            "version": _serialize_config_version(version),
            "content": content,
            "is_demo": version.source == ConfigVersion.Source.DEMO
            or version.device.is_demo,
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def compare_config_versions(request):
    if not request.user.has_perm("backups.view_configversion"):
        return Response(
            {"detail": "No tienes permiso para consultar versiones."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if not request.user.has_perm("backups.add_configcomparison"):
        return Response(
            {"detail": "No tienes permiso para comparar versiones."},
            status=status.HTTP_403_FORBIDDEN,
        )
    try:
        from_version_id = int(request.data.get("from_version_id"))
        to_version_id = int(request.data.get("to_version_id"))
    except (TypeError, ValueError):
        return Response(
            {"detail": "Selecciona dos versiones válidas."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if from_version_id == to_version_id:
        return Response(
            {"to_version_id": "Selecciona una versión diferente."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    versions = ConfigVersion.objects.select_related("device")
    from_version = get_object_or_404(versions, pk=from_version_id)
    to_version = get_object_or_404(versions, pk=to_version_id)
    if from_version.device_id != to_version.device_id:
        return Response(
            {"detail": "Las dos versiones deben pertenecer al mismo dispositivo."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        from_content = get_config_version_content(from_version)
        to_content = get_config_version_content(to_version)
    except BackupWorkflowError as error:
        return Response(
            {"detail": str(error)},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    diff_lines = list(
        difflib.unified_diff(
            from_content.splitlines(),
            to_content.splitlines(),
            fromfile=f"Versión {from_version.pk}",
            tofile=f"Versión {to_version.pk}",
            lineterm="",
        )
    )
    diff = "\n".join(diff_lines)
    added_lines = sum(
        line.startswith("+") and not line.startswith("+++")
        for line in diff_lines
    )
    removed_lines = sum(
        line.startswith("-") and not line.startswith("---")
        for line in diff_lines
    )
    summary = (
        "No se detectaron diferencias."
        if not added_lines and not removed_lines
        else f"{added_lines} líneas agregadas y {removed_lines} eliminadas."
    )
    comparison = ConfigComparison(
        device=from_version.device,
        from_version=from_version,
        to_version=to_version,
        change_summary=summary,
        created_by=request.user,
    )
    try:
        comparison.full_clean()
        comparison.save()
    except DjangoValidationError as error:
        return Response(
            {"detail": error.message_dict},
            status=status.HTTP_400_BAD_REQUEST,
        )

    return Response(
        {
            "comparison": {
                "id": comparison.pk,
                "device_id": comparison.device_id,
                "device_name": comparison.device.name,
                "from_version_id": from_version.pk,
                "to_version_id": to_version.pk,
                "change_summary": summary,
                "created_at": comparison.created_at.isoformat(),
                "is_demo": from_version.device.is_demo
                or from_version.source == ConfigVersion.Source.DEMO
                or to_version.source == ConfigVersion.Source.DEMO,
            },
            "diff": diff,
            "is_demo": from_version.device.is_demo
            or from_version.source == ConfigVersion.Source.DEMO
            or to_version.source == ConfigVersion.Source.DEMO,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def recovery_plan_list_create(request):
    if request.method == "GET":
        if not request.user.has_perm("backups.view_restoreplan"):
            return Response(
                {"detail": "No tienes permiso para consultar planes de recuperación."},
                status=status.HTTP_403_FORBIDDEN,
            )
        plans = (
            RestorePlan.objects.select_related(
                "device",
                "config_version",
                "requested_by",
                "approved_by",
            )
            .order_by("-created_at")[:500]
        )
        return Response({"plans": [_serialize_recovery_plan(plan) for plan in plans]})

    if not request.user.has_perm("backups.add_restoreplan"):
        return Response(
            {"detail": "No tienes permiso para crear planes de recuperación."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if not request.user.has_perm("backups.view_configversion"):
        return Response(
            {"detail": "Necesitas permiso para consultar versiones de configuración."},
            status=status.HTTP_403_FORBIDDEN,
        )
    try:
        device_id = int(request.data.get("device_id"))
        version_id = int(request.data.get("config_version_id"))
    except (TypeError, ValueError):
        return Response(
            {"detail": "Selecciona un dispositivo y una versión válidos."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    reason = request.data.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        return Response(
            {"reason": "Describe el motivo de la recuperación."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    version = get_object_or_404(
        ConfigVersion.objects.select_related("device"),
        pk=version_id,
    )
    plan = RestorePlan(
        device_id=device_id,
        config_version=version,
        requested_by=request.user,
        status=RestorePlan.Status.PENDING_APPROVAL,
        reason=reason.strip(),
    )
    try:
        plan.full_clean()
        plan.save()
    except DjangoValidationError as error:
        return Response(
            {"detail": error.message_dict},
            status=status.HTTP_400_BAD_REQUEST,
        )
    plan = RestorePlan.objects.select_related(
        "device",
        "config_version",
        "requested_by",
        "approved_by",
    ).get(pk=plan.pk)
    return Response(
        {"plan": _serialize_recovery_plan(plan)},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def recovery_plan_approve(request, plan_id):
    if not request.user.has_perm("backups.approve_restoreplan"):
        return Response(
            {"detail": "No tienes permiso para aprobar planes de recuperación."},
            status=status.HTTP_403_FORBIDDEN,
        )
    with transaction.atomic():
        plan = get_object_or_404(
            RestorePlan.objects.select_for_update().select_related(
                "device",
                "config_version",
                "requested_by",
                "approved_by",
            ),
            pk=plan_id,
        )
        if plan.status != RestorePlan.Status.PENDING_APPROVAL:
            return Response(
                {"detail": "Solo se pueden aprobar planes pendientes."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if plan.requested_by_id == request.user.pk:
            return Response(
                {"detail": "Quien solicita el plan no puede aprobarlo."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        plan.status = RestorePlan.Status.APPROVED
        plan.approved_by = request.user
        plan.approved_at = timezone.now()
        try:
            plan.full_clean()
        except DjangoValidationError as error:
            return Response(
                {"detail": error.message_dict},
                status=status.HTTP_400_BAD_REQUEST,
            )
        plan.save(update_fields=("status", "approved_by", "approved_at"))
    return Response({"plan": _serialize_recovery_plan(plan)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def recovery_plan_execute(request, plan_id):
    if not request.user.has_perm("backups.execute_restoreplan"):
        return Response(
            {"detail": "No tienes permiso para registrar recuperaciones ejecutadas."},
            status=status.HTTP_403_FORBIDDEN,
        )
    with transaction.atomic():
        plan = get_object_or_404(
            RestorePlan.objects.select_for_update().select_related(
                "device",
                "config_version",
                "requested_by",
                "approved_by",
            ),
            pk=plan_id,
        )
        if plan.status != RestorePlan.Status.APPROVED:
            return Response(
                {"detail": "Solo se pueden registrar planes previamente aprobados."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        plan.status = RestorePlan.Status.EXECUTED
        plan.executed_at = timezone.now()
        try:
            plan.full_clean()
        except DjangoValidationError as error:
            return Response(
                {"detail": error.message_dict},
                status=status.HTTP_400_BAD_REQUEST,
            )
        plan.save(update_fields=("status", "executed_at"))
    return Response(
        {
            "plan": _serialize_recovery_plan(plan),
            "detail": (
                "Se registró la ejecución supervisada. SIGRED no envió comandos "
                "ni modificó la configuración del dispositivo."
            ),
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_policy_run(request, policy_id):
    if not request.user.has_perm("backups.execute_backuprun"):
        return Response(
            {"detail": "No tienes permiso para ejecutar respaldos."},
            status=status.HTTP_403_FORBIDDEN,
        )
    mode = request.data.get("mode", "manual")
    if not isinstance(mode, str) or mode not in {"manual", "simulation"}:
        return Response(
            {"mode": "Usa 'manual' o 'simulation'."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if mode == "manual" and not settings.OXIDIZED_ENABLED:
        return Response(
            {"detail": "La integración con Oxidized está desactivada."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    policy = get_object_or_404(BackupPolicy, pk=policy_id)
    if not policy.is_active:
        return Response(
            {"detail": "No se puede ejecutar una política inactiva."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        run = create_backup_run(
            policy,
            request.user,
            simulation=mode == "simulation",
        )
        if mode == "simulation":
            run = simulate_backup_run(run)
        else:
            client = OxidizedClient(
                settings.OXIDIZED_BASE_URL,
                timeout=settings.OXIDIZED_TIMEOUT_SECONDS,
            )
            run = queue_backup_run(run, client)
    except BackupWorkflowError as error:
        return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)

    return Response(
        {"run": _serialize_run(run)},
        status=status.HTTP_201_CREATED,
    )
