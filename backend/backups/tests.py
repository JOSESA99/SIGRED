from types import SimpleNamespace
from unittest.mock import Mock, patch
from datetime import timedelta
from django.core import mail
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate

from .integrations import OxidizedError

from inventory.models import Device, InstitutionalUnit

from .api_views import (
    compare_config_versions,
    config_version_content,
    config_version_list,
    create_policy_run,
    policy_list,
    recovery_plan_approve,
    recovery_plan_execute,
    recovery_plan_list_create,
)
from .models import (
    BackupAttempt,
    BackupPolicy,
    BackupPolicyDevice,
    BackupRun,
    BackupSchedule,
    ConfigComparison,
    ConfigVersion,
    RestorePlan,
)
from .services import (
    BackupWorkflowError,
    _validate_device_for_oxidized,
    calculate_run_status,
    get_config_version_content,
    queue_backup_run,
    send_backup_failure_alert,
)
from .serializers import BackupScheduleInputSerializer


class BackupValidationTests(SimpleTestCase):
    def setUp(self):
        unit = InstitutionalUnit(id=1, name="OTI")
        self.device = Device(id=1, name="Switch", unit=unit)
        self.other_device = Device(id=2, name="Router", unit=unit)

    def test_cron_schedule_requires_expression(self):
        schedule = BackupSchedule(frequency=BackupSchedule.Frequency.CRON)

        with self.assertRaisesMessage(
            ValidationError,
            "La frecuencia cron requiere una expresión.",
        ):
            schedule.clean()

    def test_failed_attempt_requires_error_message(self):
        attempt = BackupAttempt(
            status=BackupAttempt.Status.FAILED,
            attempt_number=1,
        )

        with self.assertRaisesMessage(
            ValidationError,
            "Un intento fallido debe registrar el motivo del error.",
        ):
            attempt.clean()

    def test_finished_run_requires_valid_start_date(self):
        now = timezone.now()
        run = BackupRun(
            trigger_type=BackupRun.TriggerType.SCHEDULED,
            started_at=now,
            finished_at=now - timedelta(minutes=1),
        )

        with self.assertRaisesMessage(
            ValidationError,
            "La fecha de finalización no puede ser anterior al inicio.",
        ):
            run.clean()

    def test_comparison_versions_must_belong_to_device(self):
        first = ConfigVersion(id=1, device=self.device)
        second = ConfigVersion(id=2, device=self.other_device)
        comparison = ConfigComparison(
            device=self.device,
            from_version=first,
            to_version=second,
        )

        with self.assertRaisesMessage(
            ValidationError,
            "Las dos versiones deben pertenecer al dispositivo seleccionado.",
        ):
            comparison.clean()

    def test_restore_version_must_belong_to_device(self):
        version = ConfigVersion(id=1, device=self.other_device)
        plan = RestorePlan(device=self.device, config_version=version)

        with self.assertRaisesMessage(
            ValidationError,
            "La versión debe pertenecer al dispositivo que se recuperará.",
        ):
            plan.clean()

    def test_demo_device_can_be_assigned_for_simulation_without_real_backup_capability(self):
        device = Device(id=3, name="Demo switch", is_demo=True)
        policy = BackupPolicy(id=1, name="Demo policy", created_by_id=1)
        assignment = BackupPolicyDevice(policy=policy, device=device, enabled=True)

        assignment.clean()


class BackupRunStatusTests(SimpleTestCase):
    def test_all_success_is_success(self):
        status = calculate_run_status(
            [BackupAttempt.Status.SUCCESS, BackupAttempt.Status.SUCCESS]
        )

        self.assertEqual(status, BackupRun.Status.SUCCESS)

    def test_running_attempt_keeps_run_running(self):
        status = calculate_run_status(
            [BackupAttempt.Status.SUCCESS, BackupAttempt.Status.RUNNING]
        )

        self.assertEqual(status, BackupRun.Status.RUNNING)

    def test_terminal_mixed_results_are_partial(self):
        status = calculate_run_status(
            [BackupAttempt.Status.SUCCESS, BackupAttempt.Status.FAILED]
        )

        self.assertEqual(status, BackupRun.Status.PARTIAL)

    def test_all_failures_are_failed(self):
        status = calculate_run_status(
            [BackupAttempt.Status.FAILED, BackupAttempt.Status.SKIPPED]
        )

        self.assertEqual(status, BackupRun.Status.FAILED)


class BackupFailureEmailTests(SimpleTestCase):
    @override_settings(
        SIGRED_EMAIL_ENABLED=True,
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        DEFAULT_FROM_EMAIL="sigred@example.test",
    )
    @patch("backups.services.BackupSettings.objects.filter")
    def test_failure_alert_summarizes_policy_date_and_failed_devices(
        self,
        filter_settings,
    ):
        filter_settings.return_value.values_list.return_value.first.return_value = (
            "operations@example.test"
        )
        attempt = SimpleNamespace(
            device=SimpleNamespace(name="Switch-01"),
            attempt_number=2,
            error_code="oxidized_request_failed",
            error_message="Connection refused",
        )
        run = SimpleNamespace(
            pk=12,
            policy=SimpleNamespace(name="Respaldo nocturno"),
            finished_at=timezone.now(),
            status=BackupRun.Status.FAILED,
            get_status_display=lambda: "Fallida",
            attempts=Mock(),
        )
        run.attempts.filter.return_value.select_related.return_value = [attempt]

        sent = send_backup_failure_alert(run)

        self.assertTrue(sent)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["operations@example.test"])
        self.assertIn("Respaldo nocturno", mail.outbox[0].subject)
        self.assertIn("Switch-01 (intento 2)", mail.outbox[0].body)
        self.assertIn("Connection refused", mail.outbox[0].body)
        self.assertIn("Fallida", mail.outbox[0].body)

    @override_settings(SIGRED_EMAIL_ENABLED=True)
    @patch("backups.services.send_mail", side_effect=OSError("SMTP unavailable"))
    @patch("backups.services.BackupSettings.objects.filter")
    def test_smtp_delivery_failure_is_logged_on_the_run_without_raising(
        self,
        filter_settings,
        send_email,
    ):
        filter_settings.return_value.values_list.return_value.first.return_value = (
            "operations@example.test"
        )
        attempt = SimpleNamespace(
            device=SimpleNamespace(name="Switch-01"),
            attempt_number=1,
            error_code="connection_failed",
            error_message="Connection refused",
        )
        run = SimpleNamespace(
            pk=13,
            policy=SimpleNamespace(name="Respaldo nocturno"),
            finished_at=timezone.now(),
            status=BackupRun.Status.FAILED,
            get_status_display=lambda: "Fallida",
            summary="La ejecución falló.",
            save=Mock(),
            attempts=Mock(),
        )
        run.attempts.filter.return_value.select_related.return_value = [attempt]

        with self.assertLogs("backups.services", level="ERROR") as logged:
            sent = send_backup_failure_alert(run)

        self.assertFalse(sent)
        self.assertIn("No se pudo enviar la alerta", logged.output[0])
        self.assertIn("alerta por correo no pudo enviarse", run.summary)
        run.save.assert_called_once_with(update_fields=["summary"])
        send_email.assert_called_once()

    @override_settings(
        SIGRED_EMAIL_ENABLED=True,
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    )
    @patch("backups.services.BackupSettings.objects.filter")
    def test_failure_alert_is_skipped_when_run_has_no_failed_attempts(
        self,
        filter_settings,
    ):
        run = SimpleNamespace(attempts=Mock())
        run.attempts.filter.return_value.select_related.return_value = []

        self.assertFalse(send_backup_failure_alert(run))

        filter_settings.assert_not_called()
        self.assertEqual(mail.outbox, [])

    @override_settings(
        SIGRED_EMAIL_ENABLED=True,
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    )
    @patch("backups.services.send_backup_failure_alert")
    @patch("backups.services.transaction.on_commit", side_effect=lambda callback: callback())
    def test_failed_oxidized_attempt_schedules_failure_alert(
        self,
        on_commit,
        send_alert,
    ):
        attempt = SimpleNamespace(
            status=BackupAttempt.Status.PENDING,
            started_at=None,
            finished_at=None,
            error_code="",
            error_message="",
            oxidized_node_ref="node-01",
            save=Mock(),
        )
        run = SimpleNamespace(
            pk=5,
            status=BackupRun.Status.PENDING,
            started_at=None,
            finished_at=None,
            summary="",
            save=Mock(),
            attempts=Mock(),
        )
        def filter_attempts(*, status):
            if status == BackupAttempt.Status.PENDING:
                return [attempt]
            failures = Mock()
            failures.exists.return_value = True
            return failures

        run.attempts.filter.side_effect = filter_attempts
        run.attempts.values_list.return_value = [BackupAttempt.Status.FAILED]
        client = Mock()
        client.queue_node.side_effect = OxidizedError("Connection refused")

        result = queue_backup_run(run, client)

        self.assertEqual(result.status, BackupRun.Status.FAILED)
        self.assertEqual(attempt.status, BackupAttempt.Status.FAILED)
        on_commit.assert_called_once()
        send_alert.assert_called_once_with(run)


class OxidizedExecutionValidationTests(SimpleTestCase):
    def test_demo_device_cannot_be_sent_to_oxidized(self):
        device = Device(id=1, name="Demo switch", is_demo=True)

        with self.assertRaisesMessage(
            BackupWorkflowError,
            "Un dispositivo de demostración no puede enviarse a Oxidized.",
        ):
            _validate_device_for_oxidized(device)


class ConfigVersionContentTests(SimpleTestCase):
    @override_settings(OXIDIZED_GIT_REPO_PATH="C:/oxidized/configs")
    @patch("backups.services.subprocess.run")
    @patch("backups.services.ExternalIdentifier.objects.get")
    def test_reads_version_from_configured_git_commit(
        self,
        get_identifier,
        run_git,
    ):
        version = SimpleNamespace(
            source=ConfigVersion.Source.OXIDIZED,
            external_ref="a" * 40,
            device=SimpleNamespace(is_demo=False, name="Switch"),
        )
        get_identifier.return_value.external_id = "group/switch-01"
        run_git.return_value = SimpleNamespace(returncode=0, stdout=b"hostname switch-01\n")

        content = get_config_version_content(version)

        self.assertEqual(content, "hostname switch-01\n")
        command = run_git.call_args.args[0]
        self.assertIn(f"{'a' * 40}:group/switch-01", command)
        self.assertIn("--literal-pathspecs", command)

    def test_demo_version_returns_explicit_simulated_content(self):
        version = SimpleNamespace(
            source=ConfigVersion.Source.DEMO,
            device=SimpleNamespace(is_demo=True, hostname="demo-sw-01", name="Demo"),
        )

        self.assertEqual(
            get_config_version_content(version),
            "Configuración simulada para demo-sw-01",
        )

    @override_settings(OXIDIZED_GIT_REPO_PATH="C:/oxidized/configs")
    @patch("backups.services.ExternalIdentifier.objects.get")
    def test_rejects_node_path_traversal(self, get_identifier):
        version = SimpleNamespace(
            source=ConfigVersion.Source.OXIDIZED,
            external_ref="a" * 40,
            device=SimpleNamespace(is_demo=False, name="Switch"),
        )
        get_identifier.return_value.external_id = "../secrets"

        with self.assertRaisesMessage(
            BackupWorkflowError,
            "no es una ruta válida",
        ):
            get_config_version_content(version)


class BackupApiTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_policy_list_requires_view_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.get("/api/backups/policies/")
        force_authenticate(request, user=user)

        response = policy_list(request)

        self.assertEqual(response.status_code, 403)

    def test_version_list_requires_view_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.get("/api/backups/versions/")
        force_authenticate(request, user=user)

        response = config_version_list(request)

        self.assertEqual(response.status_code, 403)

    def test_version_content_requires_view_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.get("/api/backups/versions/1/content/")
        force_authenticate(request, user=user)

        response = config_version_content(request, version_id=1)

        self.assertEqual(response.status_code, 403)

    def test_comparison_requires_add_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.view_configversion",
        )
        request = self.factory.post(
            "/api/backups/comparisons/",
            {"from_version_id": 1, "to_version_id": 2},
            format="json",
        )
        force_authenticate(request, user=user)

        response = compare_config_versions(request)

        self.assertEqual(response.status_code, 403)

    def test_comparison_returns_diff_and_records_comparison(self):
        device = SimpleNamespace(id=3, is_demo=True, name="Demo switch")
        first = SimpleNamespace(
            pk=11,
            device_id=3,
            device=device,
            source=ConfigVersion.Source.DEMO,
        )
        second = SimpleNamespace(
            pk=12,
            device_id=3,
            device=device,
            source=ConfigVersion.Source.DEMO,
        )
        user = SimpleNamespace(
            pk=8,
            is_authenticated=True,
            has_perm=lambda permission: permission in {
                "backups.view_configversion",
                "backups.add_configcomparison",
            },
        )
        request = self.factory.post(
            "/api/backups/comparisons/",
            {"from_version_id": 11, "to_version_id": 12},
            format="json",
        )
        force_authenticate(request, user=user)
        comparison_record = SimpleNamespace(
            pk=21,
            device_id=3,
            device=device,
            created_at=timezone.now(),
            full_clean=Mock(),
            save=Mock(),
        )

        with (
            patch(
                "backups.api_views.get_object_or_404",
                side_effect=lambda queryset, pk: {11: first, 12: second}[pk],
            ),
            patch(
                "backups.api_views.get_config_version_content",
                side_effect=["hostname old", "hostname new"],
            ),
            patch(
                "backups.api_views.ConfigComparison",
                return_value=comparison_record,
            ),
        ):
            response = compare_config_versions(request)

        self.assertEqual(response.status_code, 201)
        self.assertIn("-hostname old", response.data["diff"])
        self.assertIn("+hostname new", response.data["diff"])
        comparison_record.full_clean.assert_called_once()
        comparison_record.save.assert_called_once()

    def test_recovery_plan_creation_requires_add_permission(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        request = self.factory.post(
            "/api/backups/recovery-plans/",
            {"device_id": 1, "config_version_id": 1, "reason": "Prueba"},
            format="json",
        )
        force_authenticate(request, user=user)

        response = recovery_plan_list_create(request)

        self.assertEqual(response.status_code, 403)

    def test_recovery_approval_and_execution_require_separate_permissions(self):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: False,
        )
        approve_request = self.factory.post("/api/backups/recovery-plans/1/approve/")
        execute_request = self.factory.post("/api/backups/recovery-plans/1/execute/")
        force_authenticate(approve_request, user=user)
        force_authenticate(execute_request, user=user)

        approve_response = recovery_plan_approve(approve_request, plan_id=1)
        execute_response = recovery_plan_execute(execute_request, plan_id=1)

        self.assertEqual(approve_response.status_code, 403)
        self.assertEqual(execute_response.status_code, 403)

    @patch("backups.api_views.transaction.atomic")
    @patch("backups.api_views.get_object_or_404")
    def test_requester_cannot_approve_their_own_recovery_plan(
        self,
        get_plan,
        atomic,
    ):
        user = SimpleNamespace(
            pk=4,
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.approve_restoreplan",
        )
        plan = SimpleNamespace(
            status=RestorePlan.Status.PENDING_APPROVAL,
            requested_by_id=user.pk,
        )
        get_plan.return_value = plan
        request = self.factory.post("/api/backups/recovery-plans/1/approve/")
        force_authenticate(request, user=user)

        response = recovery_plan_approve(request, plan_id=1)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.data["detail"],
            "Quien solicita el plan no puede aprobarlo.",
        )
        atomic.assert_called_once()

    @patch("backups.api_views.transaction.atomic")
    @patch("backups.api_views.get_object_or_404")
    def test_executor_only_registers_an_approved_supervised_plan(
        self,
        get_plan,
        atomic,
    ):
        user = SimpleNamespace(
            pk=9,
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.execute_restoreplan",
            get_username=lambda: "executor",
        )
        device = SimpleNamespace(id=3, name="Demo switch", is_demo=True)
        plan = SimpleNamespace(
            pk=6,
            device_id=3,
            device=device,
            config_version_id=11,
            config_version=SimpleNamespace(
                source=ConfigVersion.Source.DEMO,
                external_ref="demo:version",
            ),
            requested_by=SimpleNamespace(get_username=lambda: "requester"),
            approved_by=SimpleNamespace(get_username=lambda: "approver"),
            approved_by_id=8,
            status=RestorePlan.Status.APPROVED,
            reason="Recuperación supervisada",
            created_at=timezone.now(),
            approved_at=timezone.now(),
            executed_at=None,
            full_clean=Mock(),
            save=Mock(),
        )
        get_plan.return_value = plan
        request = self.factory.post("/api/backups/recovery-plans/6/execute/")
        force_authenticate(request, user=user)

        response = recovery_plan_execute(request, plan_id=6)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(plan.status, RestorePlan.Status.EXECUTED)
        self.assertIsNotNone(plan.executed_at)
        self.assertIn("no envió comandos", response.data["detail"])
        plan.full_clean.assert_called_once()
        plan.save.assert_called_once()
        atomic.assert_called_once()

    @patch("backups.api_views.simulate_backup_run")
    @patch("backups.api_views.create_backup_run")
    @patch("backups.api_views.get_object_or_404")
    @patch("backups.api_views.settings.OXIDIZED_ENABLED", False)
    def test_demo_simulation_runs_without_oxidized(
        self,
        get_policy,
        create_run,
        simulate_run,
    ):
        user = SimpleNamespace(
            is_authenticated=True,
            has_perm=lambda permission: permission == "backups.execute_backuprun",
        )
        request = self.factory.post(
            "/api/backups/policies/1/runs/",
            {"mode": "simulation"},
            format="json",
        )
        force_authenticate(request, user=user)
        policy = SimpleNamespace(pk=1, is_active=True)
        get_policy.return_value = policy

        run = SimpleNamespace(
            pk=4,
            policy_id=1,
            policy=SimpleNamespace(name="[DEMO] Respaldo"),
            status="success",
            trigger_type="manual",
            summary="Simulación exitosa.",
            created_at=timezone.now(),
            started_at=timezone.now(),
            finished_at=timezone.now(),
            attempts=Mock(),
        )
        run.attempts.select_related.return_value.all.return_value = []
        create_run.return_value = run
        simulate_run.return_value = run

        response = create_policy_run(request, policy_id=1)

        self.assertEqual(response.status_code, 201)
        create_run.assert_called_once_with(policy, user, simulation=True)
        simulate_run.assert_called_once_with(run)
        self.assertEqual(response.data["run"]["id"], 4)

    def test_cron_schedule_requires_expression_at_the_api_boundary(self):
        serializer = BackupScheduleInputSerializer(
            data={
                "frequency": BackupSchedule.Frequency.CRON,
                "cron_expression": " ",
                "timezone": "America/Lima",
            }
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("cron_expression", serializer.errors)
