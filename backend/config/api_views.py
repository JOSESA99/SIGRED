from django.contrib.auth import authenticate, login, logout
from django.db.models import Count, Q
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from backups.models import BackupPolicy, BackupRun
from inventory.models import Device


@api_view(["GET"])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def csrf(request):
    return Response({"csrfToken": get_token(request)})


@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    username = str(request.data.get("username", "")).strip()
    password = str(request.data.get("password", ""))
    user = authenticate(request, username=username, password=password)
    if user is None or not user.is_active:
        return Response({"detail": "Credenciales invalidas."}, status=400)
    login(request, user)
    return Response(
        {
            "id": user.id,
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_superuser": user.is_superuser,
            "is_staff": user.is_staff,
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    logout(request)
    return Response({"detail": "Sesion cerrada."})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user(request):
    user = request.user
    return Response(
        {
            "id": user.id,
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_superuser": user.is_superuser,
            "is_staff": user.is_staff,
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def inventory_summary(request):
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
            "is_demo",
            "unit__name",
            "location__name",
        )
    )
    return Response({"totals": devices, "devices": recent})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def policy_list(request):
    policies = list(
        BackupPolicy.objects.annotate(
            assignment_count=Count("device_assignments"),
            run_count=Count("runs"),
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
    try:
        policy = BackupPolicy.objects.annotate(
            assignment_count=Count("device_assignments"),
            run_count=Count("runs"),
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
