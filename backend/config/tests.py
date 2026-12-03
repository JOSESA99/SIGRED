from contextlib import ExitStack
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIRequestFactory
from rest_framework.test import force_authenticate

from .api_views import (
    create_policy_run,
    inventory_catalog_save,
    inventory_device_list_create,
    inventory_device_options,
    inventory_device_update,
    login_view,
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

        with patch("config.api_views.BackupPolicy.objects.get") as get_policy:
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
                "SuperiorUnit",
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
        self.assertEqual(response.data["superior_units"], [])
        self.assertEqual(response.data["units"], [])
        self.assertEqual(response.data["locations"], [])

    def test_inventory_options_include_superior_unit_for_institutional_unit(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "inventory.view_device",
        )
        request = factory.get("/api/inventory/options/")
        force_authenticate(request, user=user)
        option_data = {
            "SuperiorUnit": [
                {
                    "id": 8,
                    "name": "Ciudad Universitaria",
                    "city": "Tarapoto",
                    "description": "",
                }
            ],
            "InstitutionalUnit": [
                {
                    "id": 2,
                    "name": "FISI",
                    "code": "FISI",
                    "unit_type": "faculty",
                    "superior_unit_id": 8,
                    "superior_unit__name": "Ciudad Universitaria",
                }
            ],
            "Location": [],
            "Vendor": [],
            "DeviceModel": [],
        }

        with ExitStack() as stack:
            for model, records in option_data.items():
                manager = stack.enter_context(
                    patch(f"config.api_views.{model}.objects.filter")
                )
                manager.return_value.order_by.return_value.values.return_value = records
            response = inventory_device_options(request)

        self.assertEqual(response.data["superior_units"], option_data["SuperiorUnit"])
        self.assertEqual(response.data["units"], option_data["InstitutionalUnit"])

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

    def test_superior_unit_catalog_requires_its_add_permission(self):
        factory = APIRequestFactory()
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "inventory.add_superiorunit",
        )
        request = factory.post(
            "/api/inventory/catalogs/superior_units/",
            {"name": "Ciudad Universitaria", "city": "Tarapoto"},
            format="json",
        )
        force_authenticate(request, user=user)
        serializer = Mock()
        serializer.is_valid.return_value = True
        serializer.data = {"id": 1, "name": "Ciudad Universitaria"}
        serializer_class = Mock(return_value=serializer)

        with patch.dict(
            "config.api_views.INVENTORY_CATALOGS",
            {"superior_units": (None, serializer_class, "superiorunit")},
        ):
            response = inventory_catalog_save(
                request,
                catalog_type="superior_units",
            )

        self.assertEqual(response.status_code, 201)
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
