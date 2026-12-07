from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from inventory.models import Device

from .models import BackupPolicy, BackupRun
from .serializers import BackupPolicySerializer
from .services import (
    BackupWorkflowError,
    create_backup_run,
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
