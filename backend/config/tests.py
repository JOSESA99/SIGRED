from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory

from .api_views import login_view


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
