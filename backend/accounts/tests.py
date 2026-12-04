from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from .api_views import (
    permission_list,
    role_list_create,
    role_update,
    user_list_create,
    user_update,
)


class AccountManagementPermissionTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_user_listing_requires_view_user_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.get("/api/accounts/users/")
        force_authenticate(request, user=user)

        response = user_list_create(request)

        self.assertEqual(response.status_code, 403)

    def test_role_listing_requires_view_group_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.get("/api/accounts/roles/")
        force_authenticate(request, user=user)

        response = role_list_create(request)

        self.assertEqual(response.status_code, 403)

    def test_permission_listing_requires_permission_access(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.get("/api/accounts/permissions/")
        force_authenticate(request, user=user)

        response = permission_list(request)

        self.assertEqual(response.status_code, 403)

    def test_user_creation_requires_group_change_permission_to_assign_roles(self):
        user = SimpleNamespace(
            is_authenticated=True,
            is_superuser=False,
            has_perm=lambda permission: permission == "accounts.add_user",
        )
        request = self.factory.post(
            "/api/accounts/users/",
            {"username": "operator", "password": "Secret-pass-123", "group_ids": []},
            format="json",
        )
        force_authenticate(request, user=user)

        response = user_list_create(request)

        self.assertEqual(response.status_code, 403)

    def test_user_creation_requires_permission_change_to_assign_direct_permissions(self):
        user = SimpleNamespace(
            is_authenticated=True,
            is_superuser=False,
            has_perm=lambda permission: permission == "accounts.add_user",
        )
        request = self.factory.post(
            "/api/accounts/users/",
            {
                "username": "operator",
                "password": "Secret-pass-123",
                "permission_ids": [],
            },
            format="json",
        )
        force_authenticate(request, user=user)

        response = user_list_create(request)

        self.assertEqual(response.status_code, 403)

    def test_user_cannot_deactivate_own_account(self):
        user = SimpleNamespace(
            is_authenticated=True,
            pk=1,
            is_superuser=False,
            has_perm=lambda permission: permission == "accounts.change_user",
        )
        request = self.factory.patch(
            "/api/accounts/users/1/",
            {"is_active": False},
            format="json",
        )
        force_authenticate(request, user=user)

        with patch("accounts.api_views.User.objects.prefetch_related") as prefetch:
            prefetch.return_value.get.return_value = SimpleNamespace(
                pk=1,
                is_superuser=False,
            )
            response = user_update(request, user_id=1)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["detail"], "No puedes desactivar tu propia cuenta.")

    def test_role_creation_requires_group_change_permission_to_assign_permissions(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "auth.add_group",
        )
        request = self.factory.post(
            "/api/accounts/roles/",
            {"name": "Operadores", "permission_ids": []},
            format="json",
        )
        force_authenticate(request, user=user)

        response = role_list_create(request)

        self.assertEqual(response.status_code, 403)

    def test_role_deletion_requires_delete_group_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.delete("/api/accounts/roles/1/")
        force_authenticate(request, user=user)

        response = role_update(request, role_id=1)

        self.assertEqual(response.status_code, 403)

    def test_role_deletion_removes_the_group_and_returns_no_content(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "auth.delete_group",
        )
        role = SimpleNamespace(
            name="Custom role",
            user_set=SimpleNamespace(exists=Mock(return_value=False)),
            delete=Mock(),
        )
        request = self.factory.delete("/api/accounts/roles/1/")
        force_authenticate(request, user=user)

        with patch("accounts.api_views.Group.objects.get", return_value=role):
            response = role_update(request, role_id=1)

        self.assertEqual(response.status_code, 204)
        role.delete.assert_called_once()

    def test_role_deletion_rejects_protected_system_roles(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "auth.delete_group",
        )
        role = SimpleNamespace(
            name="Administradores SIGRED",
            user_set=SimpleNamespace(exists=Mock(return_value=False)),
            delete=Mock(),
        )
        request = self.factory.delete("/api/accounts/roles/1/")
        force_authenticate(request, user=user)

        with patch("accounts.api_views.Group.objects.get", return_value=role):
            response = role_update(request, role_id=1)

        self.assertEqual(response.status_code, 400)
        role.delete.assert_not_called()

    def test_role_deletion_rejects_roles_with_assigned_users(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "auth.delete_group",
        )
        role = SimpleNamespace(
            name="Custom role",
            user_set=SimpleNamespace(exists=Mock(return_value=True)),
            delete=Mock(),
        )
        request = self.factory.delete("/api/accounts/roles/1/")
        force_authenticate(request, user=user)

        with patch("accounts.api_views.Group.objects.get", return_value=role):
            response = role_update(request, role_id=1)

        self.assertEqual(response.status_code, 400)
        role.delete.assert_not_called()
