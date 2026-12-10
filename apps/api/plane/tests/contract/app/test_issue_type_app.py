# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Work item types are defined per workspace and enabled per project."""

from uuid import uuid4

import pytest
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from plane.db.models import (
    DraftIssue,
    Issue,
    IssueType,
    Project,
    ProjectIssueType,
    ProjectMember,
    State,
    User,
    Workspace,
    WorkspaceMember,
)


@pytest.fixture(autouse=True)
def _no_background_tasks(mock_celery):
    """Nothing asserted here depends on a background task."""


def make_project(workspace, user, identifier):
    project = Project.objects.create(name=identifier, identifier=identifier, workspace=workspace)
    ProjectMember.objects.create(project=project, member=user, workspace=workspace, role=20)
    State.objects.create(name="Todo", group="unstarted", default=True, project=project, workspace=workspace)
    return project


@pytest.fixture
def project(db, workspace, create_user):
    return make_project(workspace, create_user, "ONE")


@pytest.fixture
def foreign_type(db):
    unique = uuid4().hex[:8]
    owner = User.objects.create(email=f"owner-{unique}@plane.so", username=f"owner_{unique}")
    other = Workspace.objects.create(name="Other", slug=f"other-{unique}", owner=owner)
    return IssueType.objects.create(workspace=other, name="Foreign")


@pytest.fixture
def member_client(project):
    unique = uuid4().hex[:8]
    member = User.objects.create(email=f"member-{unique}@plane.so", username=f"member_{unique}")
    WorkspaceMember.objects.create(workspace=project.workspace, member=member, role=15)
    ProjectMember.objects.create(project=project, member=member, workspace=project.workspace, role=15)
    client = APIClient()
    client.force_authenticate(user=member)
    return client


def workspace_url(project, pk=None):
    base = f"/api/workspaces/{project.workspace.slug}/issue-types/"
    return f"{base}{pk}/" if pk else base


def project_url(project, suffix=""):
    return f"/api/workspaces/{project.workspace.slug}/projects/{project.id}/issue-types/{suffix}"


def issues_url(project, suffix=""):
    return f"/api/workspaces/{project.workspace.slug}/projects/{project.id}/issues/{suffix}"


def enable(client, project):
    response = client.post(project_url(project, "enable/"))
    assert response.status_code == status.HTTP_200_OK, response.data
    return IssueType.objects.get(workspace=project.workspace, is_default=True)


def add_type(client, project, name, **fields):
    response = client.post(workspace_url(project), {"name": name, **fields}, format="json")
    assert response.status_code == status.HTTP_201_CREATED, response.data
    enabled = client.post(project_url(project), {"issue_type": response.data["id"]}, format="json")
    assert enabled.status_code == status.HTTP_201_CREATED, enabled.data
    return IssueType.objects.get(pk=response.data["id"]), ProjectIssueType.objects.get(pk=enabled.data["id"])


@pytest.mark.contract
@pytest.mark.django_db
class TestEnableIssueTypes:
    def test_listing_does_not_enable_the_feature(self, session_client, project):
        response = session_client.get(project_url(project))

        assert response.status_code == status.HTTP_200_OK
        assert response.data == []
        assert not IssueType.objects.exists()

    def test_enable_is_idempotent_and_shares_the_workspace_default(self, session_client, project, create_user):
        second = make_project(project.workspace, create_user, "TWO")
        for target in (project, project, second):
            enable(session_client, target)

        assert IssueType.objects.filter(workspace=project.workspace).count() == 1
        assert ProjectIssueType.objects.filter(is_default=True).count() == 2
        project.refresh_from_db()
        assert project.is_issue_type_enabled is True

    def test_types_cannot_be_added_before_enabling(self, session_client, project):
        issue_type = IssueType.objects.create(workspace=project.workspace, name="Bug")

        response = session_client.post(project_url(project), {"issue_type": str(issue_type.id)}, format="json")

        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_member_cannot_manage_types(self, session_client, member_client, project):
        default = enable(session_client, project)

        assert member_client.get(project_url(project)).status_code == status.HTTP_200_OK
        assert member_client.post(project_url(project, "enable/")).status_code == status.HTTP_403_FORBIDDEN
        created = member_client.post(workspace_url(project), {"name": "Bug"}, format="json")
        assert created.status_code == status.HTTP_403_FORBIDDEN
        renamed = member_client.patch(workspace_url(project, default.id), {"name": "X"}, format="json")
        assert renamed.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.contract
@pytest.mark.django_db
class TestManageIssueTypes:
    def test_type_names_are_unique_in_the_workspace(self, session_client, project):
        enable(session_client, project)
        add_type(session_client, project, "Bug")

        response = session_client.post(workspace_url(project), {"name": "bug"}, format="json")

        assert response.status_code == status.HTTP_409_CONFLICT

    def test_type_of_another_workspace_cannot_be_enabled(self, session_client, project, foreign_type):
        enable(session_client, project)

        response = session_client.post(project_url(project), {"issue_type": str(foreign_type.id)}, format="json")

        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_enabled_type_cannot_be_repointed(self, session_client, project, foreign_type):
        enable(session_client, project)
        bug, enabled = add_type(session_client, project, "Bug")

        session_client.patch(
            project_url(project, f"{enabled.id}/"), {"issue_type": str(foreign_type.id), "level": 2}, format="json"
        )

        enabled.refresh_from_db()
        assert (enabled.issue_type_id, enabled.level) == (bug.id, 2)

    def test_default_can_be_moved_but_not_removed(self, session_client, project):
        default = enable(session_client, project)
        _, enabled = add_type(session_client, project, "Bug")

        response = session_client.patch(project_url(project, f"{enabled.id}/"), {"is_default": True}, format="json")

        assert response.data["is_default"] is True
        assert ProjectIssueType.objects.filter(project=project, is_default=True).count() == 1
        removed = session_client.delete(project_url(project, f"{enabled.id}/"))
        assert removed.status_code == status.HTTP_400_BAD_REQUEST
        assert session_client.delete(workspace_url(project, default.id)).status_code == status.HTTP_400_BAD_REQUEST

    def test_type_in_use_cannot_be_deleted(self, session_client, project):
        enable(session_client, project)
        bug, _ = add_type(session_client, project, "Bug")
        issue = Issue.objects.create(name="Broken", project=project, type=bug)

        response = session_client.delete(workspace_url(project, bug.id))
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert response.data["code"] == "WORK_ITEM_TYPE_HAS_WORK_ITEMS"

        Issue.objects.filter(pk=issue.pk).update(type=None)
        assert session_client.delete(workspace_url(project, bug.id)).status_code == status.HTTP_204_NO_CONTENT
        assert [row["issue_type_detail"]["name"] for row in session_client.get(project_url(project)).data] == [
            "Work Item"
        ]


@pytest.mark.contract
@pytest.mark.django_db
class TestWorkItemType:
    def test_type_is_saved_and_returned_by_create_detail_and_list(self, session_client, project):
        enable(session_client, project)
        bug, _ = add_type(session_client, project, "Bug")

        created = session_client.post(issues_url(project), {"name": "A", "type_id": str(bug.id)}, format="json")

        assert created.status_code == status.HTTP_201_CREATED, created.data
        assert created.data["type_id"] == bug.id
        assert session_client.get(issues_url(project, f"{created.data['id']}/")).data["type_id"] == bug.id
        assert session_client.get(issues_url(project)).data["results"][0]["type_id"] == bug.id

    def test_new_work_item_gets_the_project_default(self, session_client, project):
        default = enable(session_client, project)

        created = session_client.post(issues_url(project), {"name": "A", "type_id": None}, format="json")

        assert created.data["type_id"] == default.id

    def test_work_item_has_no_type_when_the_feature_is_off(self, session_client, project):
        created = session_client.post(issues_url(project), {"name": "A"}, format="json")

        assert created.status_code == status.HTTP_201_CREATED, created.data
        assert created.data["type_id"] is None

    def test_type_of_another_workspace_is_rejected(self, session_client, project, foreign_type):
        enable(session_client, project)
        payload = {"name": "A", "type_id": str(foreign_type.id)}

        assert session_client.post(issues_url(project), payload, format="json").status_code == 400
        issue = Issue.objects.create(name="B", project=project)
        assert session_client.patch(issues_url(project, f"{issue.id}/"), payload, format="json").status_code == 400

    def test_work_item_keeps_a_type_the_project_stopped_using(self, session_client, project):
        enable(session_client, project)
        bug, enabled = add_type(session_client, project, "Bug")
        issue = Issue.objects.create(name="A", project=project, type=bug)
        session_client.delete(project_url(project, f"{enabled.id}/"))

        response = session_client.patch(
            issues_url(project, f"{issue.id}/"), {"name": "B", "type_id": str(bug.id)}, format="json"
        )

        assert response.status_code == status.HTTP_204_NO_CONTENT, response.data
        issue.refresh_from_db()
        assert (issue.name, issue.type_id) == ("B", bug.id)

    def test_archived_epic_stays_in_the_archive(self, session_client, project):
        enable(session_client, project)
        epic, _ = add_type(session_client, project, "Epic", is_epic=True)
        issue = Issue.objects.create(name="Big", project=project, type=epic, archived_at=timezone.now().date())

        response = session_client.get(
            f"/api/workspaces/{project.workspace.slug}/projects/{project.id}/archived-issues/"
        )

        assert [row["id"] for row in response.data["results"]] == [issue.id]

    def test_draft_keeps_its_type_and_rejects_a_foreign_one(self, session_client, project, foreign_type):
        enable(session_client, project)
        bug, _ = add_type(session_client, project, "Bug")
        url = f"/api/workspaces/{project.workspace.slug}/draft-issues/"
        payload = {"name": "Draft", "project_id": str(project.id)}

        saved = session_client.post(url, {**payload, "type_id": str(bug.id)}, format="json")
        rejected = session_client.post(url, {**payload, "type_id": str(foreign_type.id)}, format="json")

        assert saved.status_code == status.HTTP_201_CREATED, saved.data
        assert DraftIssue.objects.get(name="Draft").type_id == bug.id
        assert rejected.status_code == status.HTTP_400_BAD_REQUEST
