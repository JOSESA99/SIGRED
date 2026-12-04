from urllib.parse import urlsplit, urlunsplit

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, Q
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from backups.models import BackupPolicy, BackupRun, BackupSettings, ConfigVersion
from backups.serializers import BackupSettingsSerializer
from backups.services import (
    BackupWorkflowError,
    create_backup_run,
    enforce_config_version_retention,
    queue_backup_run,
)
from backups.integrations import OxidizedClient, OxidizedError
from inventory.models import (
    CredentialProfile,
    Device,
    DeviceModel,
    InstitutionalUnit,
    Location,
    Vendor,
)
from inventory.serializers import (
    CredentialProfileSerializer,
    DeviceCreateSerializer,
    DeviceModelSerializer,
    InstitutionalUnitSerializer,
    LocationSerializer,
    VendorSerializer,
)


INVENTORY_CATALOGS = {
    "units": (
        InstitutionalUnit,
        InstitutionalUnitSerializer,
        "institutionalunit",
    ),
    "locations": (Location, LocationSerializer, "location"),
    "vendors": (Vendor, VendorSerializer, "vendor"),
    "models": (DeviceModel, DeviceModelSerializer, "devicemodel"),
}


@api_view(["GET"])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def csrf(request):
    return Response({"csrfToken": get_token(request)})


def _serialize_user(user):
    catalog_permissions = {
        catalog_type: {
            "can_add": user.has_perm(f"inventory.add_{permission_suffix}"),
            "can_change": user.has_perm(f"inventory.change_{permission_suffix}"),
        }
        for catalog_type, (_, _, permission_suffix) in INVENTORY_CATALOGS.items()
    }
    return {
        "id": user.id,
        "username": user.username,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "is_superuser": user.is_superuser,
        "is_staff": user.is_staff,
        "can_view_inventory": user.has_perm("inventory.view_device"),
        "can_add_devices": user.has_perm("inventory.add_device"),
        "can_change_devices": user.has_perm("inventory.change_device"),
        "catalog_permissions": catalog_permissions,
        "can_view_credential_profiles": user.has_perm(
            "inventory.view_credentialprofile"
        ),
        "can_add_credential_profiles": user.has_perm(
            "inventory.add_credentialprofile"
        ),
        "can_change_credential_profiles": user.has_perm(
            "inventory.change_credentialprofile"
        ),
        "can_view_backups": user.has_perm("backups.view_backuppolicy"),
        "can_view_backup_settings": user.has_perm("backups.view_backupsettings"),
        "can_change_backup_settings": user.has_perm(
            "backups.change_backupsettings"
        ),
        "can_view_runs": user.has_perm("backups.view_backuprun"),
        "can_execute_backups": user.has_perm("backups.execute_backuprun"),
        "can_view_users": user.has_perm("accounts.view_user"),
        "can_add_users": user.has_perm("accounts.add_user"),
        "can_change_users": user.has_perm("accounts.change_user"),
        "can_view_roles": user.has_perm("auth.view_group"),
        "can_add_roles": user.has_perm("auth.add_group"),
        "can_change_roles": user.has_perm("auth.change_group"),
        "can_delete_roles": user.has_perm("auth.delete_group"),
        "can_manage_direct_permissions": user.has_perm("auth.change_permission"),
        "oxidized_enabled": settings.OXIDIZED_ENABLED,
    }


@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    username = str(request.data.get("username", "")).strip()
    password = str(request.data.get("password", ""))
    user = authenticate(request, username=username, password=password)
    if user is None or not user.is_active:
        return Response({"detail": "Credenciales invalidas."}, status=400)
    login(request, user)
    return Response(_serialize_user(user))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    logout(request)
    return Response({"detail": "Sesion cerrada."})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user(request):
    return Response(_serialize_user(request.user))


def _safe_oxidized_base_url(value):
    parts = urlsplit(value)
    hostname = parts.hostname
    if not hostname:
        return "URL no válida"
    if ":" in hostname:
        hostname = f"[{hostname}]"
    try:
        port = parts.port
    except ValueError:
        port = None
    netloc = f"{hostname}:{port}" if port is not None else hostname
    return urlunsplit((parts.scheme, netloc, parts.path.rstrip("/"), "", ""))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def configuration_overview(request):
    return Response({"environment": settings.SIGRED_ENVIRONMENT})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def oxidized_configuration(request):
    if not request.user.has_perm("backups.view_backuppolicy"):
        return Response(
            {"detail": "No tienes permiso para consultar la configuración de respaldos."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return Response(
        {
            "enabled": settings.OXIDIZED_ENABLED,
            "base_url": _safe_oxidized_base_url(settings.OXIDIZED_BASE_URL),
            "timeout_seconds": settings.OXIDIZED_TIMEOUT_SECONDS,
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def test_oxidized_connection(request):
    if not request.user.has_perm("backups.execute_backuprun"):
        return Response(
            {"detail": "No tienes permiso para probar la conexión de respaldos."},
            status=status.HTTP_403_FORBIDDEN,
        )
    client = OxidizedClient(
        settings.OXIDIZED_BASE_URL,
        timeout=settings.OXIDIZED_TIMEOUT_SECONDS,
    )
    try:
        nodes = client.list_nodes()
    except OxidizedError as error:
        return Response(
            {"connected": False, "detail": str(error)},
            status=status.HTTP_502_BAD_GATEWAY,
        )
    return Response({"connected": True, "node_count": len(nodes)})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_own_password(request):
    current_password = request.data.get("current_password")
    new_password = request.data.get("new_password")
    if not isinstance(current_password, str) or not current_password:
        return Response(
            {"current_password": "Ingresa tu contraseña actual."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if not isinstance(new_password, str) or not new_password:
        return Response(
            {"new_password": "Ingresa una nueva contraseña."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if not request.user.check_password(current_password):
        return Response(
            {"current_password": "La contraseña actual no es correcta."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        validate_password(new_password, user=request.user)
    except DjangoValidationError as error:
        return Response(
            {"new_password": error.messages},
            status=status.HTTP_400_BAD_REQUEST,
        )
    request.user.set_password(new_password)
    request.user.save(update_fields=["password"])
    update_session_auth_hash(request, request.user)
    return Response({"detail": "Contraseña actualizada correctamente."})


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def credential_profile_list_create(request):
    if request.method == "GET":
        if not request.user.has_perm("inventory.view_credentialprofile"):
            return Response(
                {"detail": "No tienes permiso para consultar perfiles de credenciales."},
                status=status.HTTP_403_FORBIDDEN,
            )
        profiles = CredentialProfile.objects.order_by("name")
        return Response(
            {"profiles": CredentialProfileSerializer(profiles, many=True).data}
        )
    if not request.user.has_perm("inventory.add_credentialprofile"):
        return Response(
            {"detail": "No tienes permiso para crear perfiles de credenciales."},
            status=status.HTTP_403_FORBIDDEN,
        )
    serializer = CredentialProfileSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    serializer.save()
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def credential_profile_update(request, profile_id):
    if not request.user.has_perm("inventory.change_credentialprofile"):
        return Response(
            {"detail": "No tienes permiso para modificar perfiles de credenciales."},
            status=status.HTTP_403_FORBIDDEN,
        )
    try:
        profile = CredentialProfile.objects.get(pk=profile_id)
    except CredentialProfile.DoesNotExist:
        return Response(
            {"detail": "Perfil de credenciales no encontrado."},
            status=status.HTTP_404_NOT_FOUND,
        )
    serializer = CredentialProfileSerializer(profile, data=request.data, partial=True)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    serializer.save()
    return Response(serializer.data)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def backup_settings(request):
    if request.method == "GET":
        if not request.user.has_perm("backups.view_backupsettings"):
            return Response(
                {"detail": "No tienes permiso para consultar la configuración de respaldos."},
                status=status.HTTP_403_FORBIDDEN,
            )
    elif not request.user.has_perm("backups.change_backupsettings"):
        return Response(
            {"detail": "No tienes permiso para modificar la configuración de respaldos."},
            status=status.HTTP_403_FORBIDDEN,
        )

    record, _ = BackupSettings.objects.get_or_create(key="global")
    if request.method == "GET":
        return Response(BackupSettingsSerializer(record).data)

    serializer = BackupSettingsSerializer(record, data=request.data, partial=True)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    retention_changed = any(
        serializer.validated_data.get(field, getattr(record, field))
        != getattr(record, field)
        for field in ("retention_max_versions", "retention_days")
    )
    record = serializer.save(updated_by=request.user)
    if retention_changed:
        enforce_config_version_retention(settings_record=record)
    return Response(BackupSettingsSerializer(record).data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def inventory_summary(request):
    if not request.user.has_perm("inventory.view_device"):
        return Response(
            {"detail": "No tienes permiso para consultar el inventario."},
            status=status.HTTP_403_FORBIDDEN,
        )
    devices = Device.objects.aggregate(
        total=Count("id"),
        active=Count("id", filter=Q(status=Device.Status.ACTIVE)),
        demo=Count("id", filter=Q(is_demo=True)),
    )
    recent = list(
        Device.objects.select_related("unit", "location", "vendor", "model")
        .order_by("-updated_at")[:10]
        .values(
            "id",
            "name",
            "hostname",
            "management_ip",
            "status",
            "criticality",
            "description",
            "is_demo",
            "unit__name",
            "location__name",
        )
    )
    return Response({"totals": devices, "devices": recent})


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def inventory_device_list_create(request):
    if request.method == "GET":
        if not request.user.has_perm("inventory.view_device"):
            return Response(
                {"detail": "No tienes permiso para consultar el inventario."},
                status=status.HTTP_403_FORBIDDEN,
            )
        devices = list(
            Device.objects.order_by("name").values(
                "id",
                "name",
                "hostname",
                "management_ip",
                "serial_number",
                "asset_code",
                "device_type",
                "status",
                "criticality",
                "is_demo",
                "unit_id",
                "unit__name",
                "location_id",
                "location__name",
                "vendor_id",
                "vendor__name",
                "model_id",
                "model__name",
                "description",
            )
        )
        return Response({"devices": devices})

    if not request.user.has_perm("inventory.add_device"):
        return Response(
            {"detail": "No tienes permiso para registrar dispositivos."},
            status=status.HTTP_403_FORBIDDEN,
        )
    serializer = DeviceCreateSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    device = serializer.save()
    return Response({"id": device.pk}, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def inventory_device_update(request, device_id):
    if not request.user.has_perm("inventory.change_device"):
        return Response(
            {"detail": "No tienes permiso para modificar dispositivos."},
            status=status.HTTP_403_FORBIDDEN,
        )
    try:
        device = Device.objects.get(pk=device_id)
    except Device.DoesNotExist:
        return Response(
            {"detail": "Dispositivo no encontrado."},
            status=status.HTTP_404_NOT_FOUND,
        )
    serializer = DeviceCreateSerializer(device, data=request.data, partial=True)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    serializer.save()
    return Response({"id": device.pk})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def inventory_device_options(request):
    catalog_permissions = (
        f"inventory.{action}_{permission_suffix}"
        for action in ("view", "add", "change")
        for _, _, permission_suffix in INVENTORY_CATALOGS.values()
    )
    if not (
        request.user.has_perm("inventory.view_device")
        or request.user.has_perm("inventory.add_device")
        or any(request.user.has_perm(permission) for permission in catalog_permissions)
    ):
        return Response(
            {"detail": "No tienes permiso para consultar el inventario."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return Response(
        {
            "units": list(
                InstitutionalUnit.objects.filter(is_active=True)
                .order_by("name")
                .values(
                    "id",
                    "name",
                    "code",
                    "unit_type",
                    "parent_id",
                    "parent__name",
                )
            ),
            "locations": list(
                Location.objects.filter(is_active=True)
                .order_by("name")
                .values(
                    "id",
                    "name",
                    "unit_id",
                    "unit__name",
                    "location_type",
                    "parent_id",
                    "parent__name",
                    "description",
                )
            ),
            "vendors": list(
                Vendor.objects.filter(is_active=True)
                .order_by("name")
                .values("id", "name", "website")
            ),
            "models": list(
                DeviceModel.objects.filter(is_active=True)
                .order_by("name")
                .values(
                    "id",
                    "name",
                    "vendor_id",
                    "vendor__name",
                    "device_family",
                    "device_type",
                )
            ),
            "device_types": [
                {"value": value, "label": label}
                for value, label in DeviceModel.DeviceType.choices
            ],
            "statuses": [
                {"value": value, "label": label}
                for value, label in Device.Status.choices
            ],
            "criticalities": [
                {"value": value, "label": label}
                for value, label in Device.Criticality.choices
            ],
            "unit_types": [
                {"value": value, "label": label}
                for value, label in InstitutionalUnit.UnitType.choices
            ],
            "location_types": [
                {"value": value, "label": label}
                for value, label in Location.LocationType.choices
            ],
        }
    )


@api_view(["GET", "POST", "PATCH"])
@permission_classes([IsAuthenticated])
def inventory_catalog_save(request, catalog_type, object_id=None):
    catalog = INVENTORY_CATALOGS.get(catalog_type)
    if catalog is None:
        return Response(
            {"detail": "Tipo de catálogo no reconocido."},
            status=status.HTTP_404_NOT_FOUND,
        )
    model, serializer_class, permission_suffix = catalog
    if request.method == "GET":
        can_view = request.user.has_perm(
            "inventory.view_device"
        ) or request.user.has_perm(f"inventory.view_{permission_suffix}")
        if not can_view:
            return Response(
                {"detail": "No tienes permiso para consultar este catálogo."},
                status=status.HTTP_403_FORBIDDEN,
            )
        records = model.objects.order_by("name")
        return Response({"catalogs": serializer_class(records, many=True).data})

    action = "change" if request.method == "PATCH" else "add"
    if not request.user.has_perm(f"inventory.{action}_{permission_suffix}"):
        return Response(
            {"detail": "No tienes permiso para administrar este catálogo."},
            status=status.HTTP_403_FORBIDDEN,
        )

    instance = None
    if request.method == "PATCH":
        if object_id is None:
            return Response(
                {"detail": "Falta el identificador del registro."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            instance = model.objects.get(pk=object_id)
        except model.DoesNotExist:
            return Response(
                {"detail": "Registro de catálogo no encontrado."},
                status=status.HTTP_404_NOT_FOUND,
            )

    serializer = serializer_class(
        instance,
        data=request.data,
        partial=request.method == "PATCH",
    )
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    serializer.save()
    return Response(
        serializer.data,
        status=(
            status.HTTP_201_CREATED
            if request.method == "POST"
            else status.HTTP_200_OK
        ),
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def policy_list(request):
    if not request.user.has_perm("backups.view_backuppolicy"):
        return Response(
            {"detail": "No tienes permiso para consultar políticas."},
            status=status.HTTP_403_FORBIDDEN,
        )
    policies = list(
        BackupPolicy.objects.annotate(
            assignment_count=Count("device_assignments", distinct=True),
            run_count=Count("runs", distinct=True),
        )
        .order_by("name")
        .values(
            "id",
            "name",
            "description",
            "is_active",
            "default_retry_count",
            "default_timeout_seconds",
            "assignment_count",
            "run_count",
        )
    )
    return Response({"policies": policies})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def policy_detail(request, policy_id):
    if not request.user.has_perm("backups.view_backuppolicy"):
        return Response(
            {"detail": "No tienes permiso para consultar políticas."},
            status=status.HTTP_403_FORBIDDEN,
        )
    try:
        policy = BackupPolicy.objects.annotate(
            assignment_count=Count("device_assignments", distinct=True),
            run_count=Count("runs", distinct=True),
        ).get(id=policy_id)
    except BackupPolicy.DoesNotExist:
        return Response({"detail": "Politica no encontrada."}, status=404)

    runs = list(
        BackupRun.objects.filter(policy=policy)
        .order_by("-created_at")[:20]
        .values(
            "id",
            "status",
            "trigger_type",
            "started_at",
            "finished_at",
            "summary",
            "created_at",
        )
    )
    return Response(
        {
            "policy": {
                "id": policy.id,
                "name": policy.name,
                "description": policy.description,
                "is_active": policy.is_active,
                "default_retry_count": policy.default_retry_count,
                "default_timeout_seconds": policy.default_timeout_seconds,
                "assignment_count": policy.assignment_count,
                "run_count": policy.run_count,
            },
            "runs": runs,
        }
    )


def _serialize_run(run):
    return {
        "id": run.id,
        "policy_id": run.policy_id,
        "policy_name": run.policy.name,
        "status": run.status,
        "trigger_type": run.trigger_type,
        "summary": run.summary,
        "created_at": run.created_at.isoformat(),
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "finished_at": run.finished_at.isoformat() if run.finished_at else None,
        "attempts": [
            {
                "id": attempt.id,
                "device_id": attempt.device_id,
                "device_name": attempt.device.name,
                "status": attempt.status,
                "error_code": attempt.error_code,
                "error_message": attempt.error_message,
            }
            for attempt in run.attempts.select_related("device").all()
        ],
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def backup_run_list(request):
    if not request.user.has_perm("backups.view_backuprun"):
        return Response(
            {"detail": "No tienes permiso para consultar ejecuciones."},
            status=status.HTTP_403_FORBIDDEN,
        )
    runs = (
        BackupRun.objects.select_related("policy")
        .prefetch_related("attempts__device")
        .order_by("-created_at")[:20]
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
    if not settings.OXIDIZED_ENABLED:
        return Response(
            {"detail": "La integración con Oxidized está desactivada."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        policy = BackupPolicy.objects.get(pk=policy_id)
    except BackupPolicy.DoesNotExist:
        return Response(
            {"detail": "Política no encontrada."},
            status=status.HTTP_404_NOT_FOUND,
        )

    try:
        run = create_backup_run(policy, request.user)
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
