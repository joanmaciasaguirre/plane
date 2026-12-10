# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""The workspace activity log lists work item activity to workspace admins, for the projects they belong to."""

from datetime import timedelta
from uuid import uuid4

import pytest
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from plane.db.models import Issue, IssueActivity, Project, ProjectMember, User, WorkspaceMember


def make_user(workspace, role):
    unique = uuid4().hex[:8]
    user = User.objects.create(email=f"user-{unique}@plane.so", username=f"user_{unique}")
    WorkspaceMember.objects.create(workspace=workspace, member=user, role=role)
    return user


def make_activity(workspace, identifier, actor, member=None, field="priority"):
    project = Project.objects.create(name=identifier, identifier=identifier, workspace=workspace)
    if member:
        ProjectMember.objects.create(project=project, member=member, workspace=workspace, role=20)
    issue = Issue.objects.create(name=identifier, project=project)
    return IssueActivity.objects.create(issue=issue, project=project, actor=actor, verb="updated", field=field)


def ids(response):
    assert response.status_code == status.HTTP_200_OK, response.data
    return {str(row["id"]) for row in response.data["results"]}


@pytest.fixture
def url(workspace):
    return f"/api/workspaces/{workspace.slug}/activity-logs/"


@pytest.mark.contract
@pytest.mark.django_db
class TestWorkspaceActivityLog:
    def test_lists_only_projects_the_admin_belongs_to(self, session_client, workspace, create_user, url):
        joined = make_activity(workspace, "IN", create_user, member=create_user)
        make_activity(workspace, "OUT", create_user)

        assert ids(session_client.get(url)) == {str(joined.id)}

    def test_filters_by_project_member_and_date(self, session_client, workspace, create_user, url):
        other = make_user(workspace, 15)
        first = make_activity(workspace, "ONE", create_user, member=create_user)
        second = make_activity(workspace, "TWO", other, member=create_user)
        IssueActivity.objects.filter(pk=first.pk).update(created_at=timezone.now() - timedelta(days=40))
        recent = (timezone.now() - timedelta(days=30)).date().isoformat()

        assert ids(session_client.get(url)) == {str(first.id), str(second.id)}
        assert ids(session_client.get(url, {"project": str(first.project_id)})) == {str(first.id)}
        assert ids(session_client.get(url, {"project": [str(first.project_id), str(second.project_id)]})) == {
            str(first.id),
            str(second.id),
        }
        assert ids(session_client.get(url, {"member": str(other.id)})) == {str(second.id)}
        assert ids(session_client.get(url, {"start_date": recent})) == {str(second.id)}

    def test_includes_created_items_but_not_comments(self, session_client, workspace, create_user, url):
        created = make_activity(workspace, "NEW", create_user, member=create_user, field=None)
        make_activity(workspace, "SAY", create_user, member=create_user, field="comment")

        assert ids(session_client.get(url)) == {str(created.id)}

    @pytest.mark.parametrize("params", [{"project": "nope"}, {"start_date": "nope"}])
    def test_invalid_filter_is_a_bad_request(self, session_client, url, params):
        assert session_client.get(url, params).status_code == status.HTTP_400_BAD_REQUEST

    @pytest.mark.parametrize("role", [15, 5])
    def test_only_workspace_admins_have_access(self, workspace, url, role):
        client = APIClient()
        client.force_authenticate(user=make_user(workspace, role))

        assert client.get(url).status_code == status.HTTP_403_FORBIDDEN
