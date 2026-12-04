from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.db.models import Count
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .serializers import (
    ManagedUserReadSerializer,
    ManagedUserWriteSerializer,
    ROLE_PERMISSION_APP_LABELS,
    RoleWriteSerializer,
)
from .role_policy import PROTECTED_SYSTEM_ROLE_NAMES


User = get_user_model()


def _permission_response(user, permission):
    if not user.has_perm(permission):
        return Response(
            {"detail": "No tienes permiso para administrar usuarios y roles."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


def _has_group_change_permission(user):
    return user.has_perm("auth.change_group")


def _serialize_role(group):
    return {
        "id": group.pk,
        "name": group.name,
        "member_count": group.member_count,
        "is_protected": group.name in PROTECTED_SYSTEM_ROLE_NAMES,
        "permission_ids": [permission.pk for permission in group.permissions.all()],
    }


def _available_permissions():
    return (
        Permission.objects.filter(
            content_type__app_label__in=ROLE_PERMISSION_APP_LABELS
        )
        .select_related("content_type")
        .order_by("content_type__app_label", "content_type__model", "name")
    )


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def user_list_create(request):
    if request.method == "GET":
        denied = _permission_response(request.user, "accounts.view_user")
        if denied:
            return denied
        users = User.objects.prefetch_related(
            "groups",
            "user_permissions",
        ).order_by("username")
        return Response({"users": ManagedUserReadSerializer(users, many=True).data})

    denied = _permission_response(request.user, "accounts.add_user")
    if denied:
        return denied
    if "group_ids" in request.data and not _has_group_change_permission(request.user):
        return _permission_response(request.user, "auth.change_group")
    if "permission_ids" in request.data and not request.user.has_perm(
        "auth.change_permission"
    ):
        return _permission_response(request.user, "auth.change_permission")
    if "is_staff" in request.data and not request.user.is_superuser:
        return Response(
            {"detail": "Solo un superusuario puede asignar acceso al Django Admin."},
            status=status.HTTP_403_FORBIDDEN,
        )
    serializer = ManagedUserWriteSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    user = serializer.save()
    return Response(
        {"user": ManagedUserReadSerializer(user).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def user_update(request, user_id):
    denied = _permission_response(request.user, "accounts.change_user")
    if denied:
        return denied
    try:
        user = User.objects.prefetch_related(
            "groups",
            "user_permissions",
        ).get(pk=user_id)
    except User.DoesNotExist:
        return Response(
            {"detail": "Usuario no encontrado."},
            status=status.HTTP_404_NOT_FOUND,
        )
    if user.is_superuser and not request.user.is_superuser:
        return Response(
            {"detail": "Solo un superusuario puede modificar otra cuenta superusuario."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if user.pk == request.user.pk and request.data.get("is_active") is False:
        return Response(
            {"detail": "No puedes desactivar tu propia cuenta."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if "group_ids" in request.data and not _has_group_change_permission(request.user):
        return _permission_response(request.user, "auth.change_group")
    if "permission_ids" in request.data and not request.user.has_perm(
        "auth.change_permission"
    ):
        return _permission_response(request.user, "auth.change_permission")
    if "is_staff" in request.data and not request.user.is_superuser:
        return Response(
            {"detail": "Solo un superusuario puede asignar acceso al Django Admin."},
            status=status.HTTP_403_FORBIDDEN,
        )
    serializer = ManagedUserWriteSerializer(
        user,
        data=request.data,
        partial=True,
    )
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    user = serializer.save()
    return Response({"user": ManagedUserReadSerializer(user).data})


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def role_list_create(request):
    if request.method == "GET":
        denied = _permission_response(request.user, "auth.view_group")
        if denied:
            return denied
        roles = (
            Group.objects.annotate(member_count=Count("user", distinct=True))
            .prefetch_related("permissions")
            .order_by("name")
        )
        return Response(
            {
                "roles": [_serialize_role(role) for role in roles],
                "permissions": [
                    {
                        "id": permission.pk,
                        "name": permission.name,
                        "codename": permission.codename,
                        "app_label": permission.content_type.app_label,
                        "model": permission.content_type.model,
                    }
                    for permission in _available_permissions()
                ],
            }
        )

    denied = _permission_response(request.user, "auth.add_group")
    if denied:
        return denied
    if "permission_ids" in request.data and not _has_group_change_permission(request.user):
        return _permission_response(request.user, "auth.change_group")
    serializer = RoleWriteSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    role = serializer.save()
    role.member_count = 0
    return Response(_serialize_role(role), status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
def role_update(request, role_id):
    permission = (
        "auth.delete_group"
        if request.method == "DELETE"
        else "auth.change_group"
    )
    denied = _permission_response(request.user, permission)
    if denied:
        return denied
    try:
        role = Group.objects.get(pk=role_id)
    except Group.DoesNotExist:
        return Response(
            {"detail": "Rol no encontrado."},
            status=status.HTTP_404_NOT_FOUND,
        )
    if request.method == "DELETE":
        if role.name in PROTECTED_SYSTEM_ROLE_NAMES:
            return Response(
                {"detail": "No se puede eliminar un rol protegido del sistema."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if role.user_set.exists():
            return Response(
                {"detail": "No se puede eliminar un rol que tiene usuarios asignados."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        role.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    if (
        role.name in PROTECTED_SYSTEM_ROLE_NAMES
        and request.data.get("name", role.name) != role.name
    ):
        return Response(
            {"detail": "No se puede cambiar el nombre de un rol protegido del sistema."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    serializer = RoleWriteSerializer(role, data=request.data, partial=True)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    role = serializer.save()
    role.member_count = role.user_set.count()
    return Response(_serialize_role(role))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def permission_list(request):
    if not (
        request.user.has_perm("auth.view_permission")
        or request.user.has_perm("auth.change_permission")
    ):
        return _permission_response(request.user, "auth.view_permission")
    return Response(
        {
            "permissions": [
                {
                    "id": permission.pk,
                    "name": permission.name,
                    "codename": permission.codename,
                    "app_label": permission.content_type.app_label,
                    "model": permission.content_type.model,
                }
                for permission in _available_permissions()
            ]
        }
    )
