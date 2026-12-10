from contextlib import ExitStack
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIRequestFactory
from rest_framework.test import force_authenticate

from backups.api_views import create_policy_run
from inventory.serializers import CredentialProfileSerializer

from .api_views import (
    _safe_oxidized_base_url,
    backup_settings,
    change_own_password,
    configuration_overview,
    oxidized_configuration,
    inventory_catalog_save,
    inventory_device_list_create,
    inventory_device_options,
    inventory_device_update,
    login_view,
    test_backup_notification_email as test_backup_notification_email_view,
    test_oxidized_connection as test_oxidized_connection_view,
)


class LoginViewTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    @patch("config.api_views.login")
    @patch("config.api_views.authenticate")
    def test_valid_credentials_return_authenticated_user(self, authenticate, login):
        user = SimpleNamespace(
            id=7,
            username="operator",
            first_name="Network",
            last_name="Operator",
            is_superuser=False,
            is_staff=False,
            is_active=True,
            has_perm=lambda permission: True,
        )
        authenticate.return_value = user
        request = self.factory.post(
            "/api/auth/login/",
            {"username": "operator", "password": "valid-password"},
            format="json",
        )

        response = login_view(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "operator")
        self.assertTrue(response.data["catalog_permissions"]["vendors"]["can_add"])
        self.assertTrue(response.data["catalog_permissions"]["models"]["can_change"])
        login.assert_called_once()

    @patch("config.api_views.login")
    @patch("config.api_views.authenticate", return_value=None)
    def test_invalid_credentials_do_not_create_session(self, authenticate, login):
        request = self.factory.post(
            "/api/auth/login/",
            {"username": "operator", "password": "invalid-password"},
            format="json",
        )

        response = login_view(request)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["detail"], "Credenciales invalidas.")
        login.assert_not_called()


class BackupExecutionApiTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_execution_requires_explicit_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.post("/api/backups/policies/1/runs/")
        force_authenticate(request, user=user)

        response = create_policy_run(request, policy_id=1)

        self.assertEqual(response.status_code, 403)

    @override_settings(OXIDIZED_ENABLED=False)
    def test_execution_stays_disabled_by_default(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.execute_backuprun",
        )
        request = self.factory.post("/api/backups/policies/1/runs/")
        force_authenticate(request, user=user)

        with patch("backups.api_views.get_object_or_404") as get_policy:
            response = create_policy_run(request, policy_id=1)

        self.assertEqual(response.status_code, 503)
        get_policy.assert_not_called()


class InventoryWriteApiTests(SimpleTestCase):
    def test_inventory_view_permission_can_load_catalog_options(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "inventory.view_device",
        )
        request = factory.get("/api/inventory/options/")
        force_authenticate(request, user=user)
        with ExitStack() as stack:
            for model in (
                "InstitutionalUnit",
                "Location",
                "Vendor",
                "DeviceModel",
            ):
                manager = stack.enter_context(
                    patch(f"config.api_views.{model}.objects.filter")
                )
                manager.return_value.order_by.return_value.values.return_value = []
            response = inventory_device_options(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["units"], [])
        self.assertEqual(response.data["locations"], [])

    def test_catalog_creation_saves_and_returns_created_record(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: True,
        )
        request = factory.post(
            "/api/inventory/catalogs/units/",
            {"name": "Test unit"},
            format="json",
        )
        force_authenticate(request, user=user)
        serializer = Mock()
        serializer.is_valid.return_value = True
        serializer.data = {"id": 1, "name": "Test unit"}
        serializer_class = Mock(return_value=serializer)

        with patch.dict(
            "config.api_views.INVENTORY_CATALOGS",
            {"units": (None, serializer_class, "institutionalunit")},
        ):
            response = inventory_catalog_save(request, catalog_type="units")

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data, {"id": 1, "name": "Test unit"})
        serializer.save.assert_called_once()

    def test_catalog_list_includes_records_for_inventory_viewers(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "inventory.view_device",
        )
        request = factory.get("/api/inventory/catalogs/units/")
        force_authenticate(request, user=user)
        manager = Mock()
        manager.order_by.return_value = ["unit-record"]
        model = SimpleNamespace(objects=manager)
        serializer = Mock()
        serializer.data = [{"id": 1, "name": "Test unit", "is_active": False}]
        serializer_class = Mock(return_value=serializer)

        with patch.dict(
            "config.api_views.INVENTORY_CATALOGS",
            {"units": (model, serializer_class, "institutionalunit")},
        ):
            response = inventory_catalog_save(request, catalog_type="units")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["catalogs"], serializer.data)
        manager.order_by.assert_called_once_with("name")
        serializer_class.assert_called_once_with(["unit-record"], many=True)

    def test_device_creation_requires_add_permission(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = factory.post("/api/inventory/devices/", {}, format="json")
        force_authenticate(request, user=user)

        response = inventory_device_list_create(request)

        self.assertEqual(response.status_code, 403)

    def test_device_update_uses_change_permission_and_partial_serializer(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "inventory.change_device",
        )
        request = factory.patch(
            "/api/inventory/devices/7/",
            {"name": "Updated device"},
            format="json",
        )
        force_authenticate(request, user=user)
        device = SimpleNamespace(pk=7)
        serializer = Mock()
        serializer.is_valid.return_value = True

        with (
            patch("config.api_views.Device.objects.get", return_value=device),
            patch("config.api_views.DeviceCreateSerializer", return_value=serializer) as serializer_class,
        ):
            response = inventory_device_update(request, device_id=7)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"id": 7})
        serializer_class.assert_called_once_with(
            device,
            data={"name": "Updated device"},
            partial=True,
        )
        serializer.save.assert_called_once()

    def test_device_update_requires_change_permission(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(is_authenticated=True, has_perm=lambda permission: False)
        request = factory.patch("/api/inventory/devices/7/", {}, format="json")
        force_authenticate(request, user=user)

        with patch("config.api_views.Device.objects.get") as get_device:
            response = inventory_device_update(request, device_id=7)

        self.assertEqual(response.status_code, 403)
        get_device.assert_not_called()

    def test_catalog_creation_requires_model_permission(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = factory.post(
            "/api/inventory/catalogs/units/",
            {"name": "Test unit"},
            format="json",
        )
        force_authenticate(request, user=user)

        response = inventory_catalog_save(request, catalog_type="units")

        self.assertEqual(response.status_code, 403)


class ConfigurationApiTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_oxidized_url_removes_credentials_query_and_fragment(self):
        safe_url = _safe_oxidized_base_url(
            "https://operator:private@oxidized.example:8888/api/"
            "?token=private#node"
        )

        self.assertEqual(safe_url, "https://oxidized.example:8888/api")

    @override_settings(SIGRED_ENVIRONMENT="DEMO")
    def test_configuration_overview_reports_environment(self):
        user = SimpleNamespace(is_authenticated=True)
        request = self.factory.get("/api/configuration/overview/")
        force_authenticate(request, user=user)

        response = configuration_overview(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"environment": "DEMO"})

    @override_settings(
        OXIDIZED_ENABLED=True,
        OXIDIZED_BASE_URL="http://operator:private@oxidized.example:8888/",
        OXIDIZED_TIMEOUT_SECONDS=12,
    )
    def test_oxidized_configuration_returns_sanitized_settings(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.view_backuppolicy",
        )
        request = self.factory.get("/api/configuration/oxidized/")
        force_authenticate(request, user=user)

        response = oxidized_configuration(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data,
            {
                "enabled": True,
                "base_url": "http://oxidized.example:8888",
                "timeout_seconds": 12,
            },
        )

    def test_oxidized_connection_requires_execute_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.post("/api/configuration/oxidized/test/")
        force_authenticate(request, user=user)

        with patch("config.api_views.OxidizedClient") as client_class:
            response = test_oxidized_connection_view(request)

        self.assertEqual(response.status_code, 403)
        client_class.assert_not_called()

    def test_oxidized_connection_returns_node_count(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.execute_backuprun",
        )
        request = self.factory.post("/api/configuration/oxidized/test/")
        force_authenticate(request, user=user)

        with patch("config.api_views.OxidizedClient") as client_class:
            client_class.return_value.list_nodes.return_value = ["router-1", "switch-1"]
            response = test_oxidized_connection_view(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"connected": True, "node_count": 2})

    def test_backup_settings_update_applies_retention_when_limits_change(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.change_backupsettings",
        )
        request = self.factory.patch(
            "/api/configuration/backup-settings/",
            {"retention_max_versions": 20},
            format="json",
        )
        force_authenticate(request, user=user)
        record = SimpleNamespace(retention_max_versions=30, retention_days=365)
        serializer = Mock()
        serializer.is_valid.return_value = True
        serializer.validated_data = {"retention_max_versions": 20}
        serializer.save.return_value = record
        serializer.data = {"retention_max_versions": 20}

        with (
            patch(
                "config.api_views.BackupSettings.objects.get_or_create",
                return_value=(record, False),
            ),
            patch("config.api_views.BackupSettingsSerializer", return_value=serializer),
            patch("config.api_views.enforce_config_version_retention") as enforce_retention,
        ):
            response = backup_settings(request)

        self.assertEqual(response.status_code, 200)
        serializer.save.assert_called_once_with(updated_by=user)
        enforce_retention.assert_called_once_with(settings_record=record)

    def test_test_email_requires_backup_settings_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.post("/api/configuration/backup-settings/test-email/")
        force_authenticate(request, user=user)

        with patch("config.api_views.send_mail") as send_email:
            response = test_backup_notification_email_view(request)

        self.assertEqual(response.status_code, 403)
        send_email.assert_not_called()

    @override_settings(
        SIGRED_EMAIL_ENABLED=True,
        DEFAULT_FROM_EMAIL="sigred@example.test",
    )
    def test_test_email_sends_to_the_saved_notification_address(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.change_backupsettings",
        )
        request = self.factory.post("/api/configuration/backup-settings/test-email/")
        force_authenticate(request, user=user)
        record = SimpleNamespace(failure_notification_email="ops@example.test")

        with (
            patch(
                "config.api_views.BackupSettings.objects.get_or_create",
                return_value=(record, False),
            ),
            patch("config.api_views.send_mail", return_value=1) as send_email,
        ):
            response = test_backup_notification_email_view(request)

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["sent"])
        self.assertEqual(send_email.call_args.args[3], ["ops@example.test"])

    @override_settings(SIGRED_EMAIL_ENABLED=False)
    def test_test_email_reports_missing_smtp_configuration(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.change_backupsettings",
        )
        request = self.factory.post("/api/configuration/backup-settings/test-email/")
        force_authenticate(request, user=user)

        with patch("config.api_views.send_mail") as send_email:
            response = test_backup_notification_email_view(request)

        self.assertEqual(response.status_code, 503)
        send_email.assert_not_called()

    @override_settings(
        SIGRED_EMAIL_ENABLED=True,
        DEFAULT_FROM_EMAIL="sigred@example.test",
    )
    def test_test_email_reports_smtp_delivery_failure(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.change_backupsettings",
        )
        request = self.factory.post("/api/configuration/backup-settings/test-email/")
        force_authenticate(request, user=user)
        record = SimpleNamespace(failure_notification_email="ops@example.test")

        with (
            patch(
                "config.api_views.BackupSettings.objects.get_or_create",
                return_value=(record, False),
            ),
            patch("config.api_views.send_mail", side_effect=OSError("SMTP unavailable")),
        ):
            with self.assertLogs("config.api_views", level="ERROR"):
                response = test_backup_notification_email_view(request)

        self.assertEqual(response.status_code, 502)
        self.assertIn("No se pudo enviar", response.data["detail"])

    def test_credential_profile_serializer_does_not_expose_secret_fields(self):
        serializer = CredentialProfileSerializer()

        self.assertNotIn("password", serializer.fields)
        self.assertNotIn("secret", serializer.fields)
        self.assertIn("storage_reference", serializer.fields)

    @patch("config.api_views.update_session_auth_hash")
    @patch("config.api_views.validate_password")
    def test_user_can_change_own_password(self, validate_password, update_session_auth_hash):
        user = SimpleNamespace(
            is_authenticated=True,
            check_password=lambda value: value == "current",
            set_password=Mock(),
            save=Mock(),
        )
        request = self.factory.post(
            "/api/auth/change-password/",
            {"current_password": "current", "new_password": "new-strong-password"},
            format="json",
        )
        force_authenticate(request, user=user)

        response = change_own_password(request)

        self.assertEqual(response.status_code, 200)
        user.set_password.assert_called_once_with("new-strong-password")
        user.save.assert_called_once_with(update_fields=["password"])
        validate_password.assert_called_once_with("new-strong-password", user=user)
        update_session_auth_hash.assert_called_once()
        session_request, session_user = update_session_auth_hash.call_args.args
        self.assertIs(session_request.user, user)
        self.assertIs(session_user, user)
