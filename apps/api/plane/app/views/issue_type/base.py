# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from ..base import BaseViewSet
from plane.app.serializers import IssueTypeSerializer, ProjectIssueTypeSerializer
from plane.app.permissions import allow_permission, ROLE
from plane.db.models import IssueType, ProjectIssueType, Workspace


class IssueTypeViewSet(BaseViewSet):
    """Workspace-level management of work item types (e.g. Task, Bug, Epic)."""

    serializer_class = IssueTypeSerializer
    model = IssueType

    def get_queryset(self):
        return self.filter_queryset(
            super().get_queryset().filter(workspace__slug=self.kwargs.get("slug")).order_by("level", "name")
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def list(self, request, slug):
        return super().list(request, slug)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def retrieve(self, request, slug, pk):
        return super().retrieve(request, slug, pk)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def create(self, request, slug):
        workspace = Workspace.objects.get(slug=slug)
        serializer = IssueTypeSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(workspace_id=workspace.id)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def partial_update(self, request, slug, pk):
        issue_type = IssueType.objects.get(workspace__slug=slug, pk=pk)
        if issue_type.is_default and request.data.get("is_active") is False:
            return Response(
                {"error": "The default work item type cannot be deactivated."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = IssueTypeSerializer(issue_type, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def destroy(self, request, slug, pk):
        issue_type = IssueType.objects.get(workspace__slug=slug, pk=pk)
        if issue_type.is_default:
            return Response(
                {"error": "The default work item type cannot be deleted."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        issue_type.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectIssueTypeViewSet(BaseViewSet):
    """Project-level enablement of workspace work item types.

    Lazily bootstraps a workspace-default "Task" type the first time a
    project's enabled types are listed, so a fresh workspace always has one
    enabled, non-deletable type to fall back on.
    """

    serializer_class = ProjectIssueTypeSerializer
    model = ProjectIssueType

    def get_queryset(self):
        return self.filter_queryset(
            super()
            .get_queryset()
            .filter(workspace__slug=self.kwargs.get("slug"))
            .filter(project_id=self.kwargs.get("project_id"))
            .select_related("issue_type")
            .order_by("level", "issue_type__name")
        )

    def _ensure_default_type(self, slug, project_id):
        if ProjectIssueType.objects.filter(project_id=project_id).exists():
            return
        workspace = Workspace.objects.get(slug=slug)
        default_type, _ = IssueType.objects.get_or_create(
            workspace=workspace,
            is_default=True,
            defaults={"name": "Task", "is_epic": False, "is_active": True},
        )
        ProjectIssueType.objects.get_or_create(
            project_id=project_id, issue_type=default_type, defaults={"is_default": True}
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def list(self, request, slug, project_id):
        self._ensure_default_type(slug, project_id)
        return super().list(request, slug, project_id)

    @allow_permission([ROLE.ADMIN])
    def create(self, request, slug, project_id):
        serializer = ProjectIssueTypeSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save(project_id=project_id)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission([ROLE.ADMIN])
    def partial_update(self, request, slug, project_id, pk):
        project_issue_type = ProjectIssueType.objects.get(workspace__slug=slug, project_id=project_id, pk=pk)
        if request.data.get("is_default") is True:
            ProjectIssueType.objects.filter(project_id=project_id).exclude(pk=pk).update(is_default=False)
        serializer = ProjectIssueTypeSerializer(project_issue_type, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission([ROLE.ADMIN])
    def destroy(self, request, slug, project_id, pk):
        project_issue_type = ProjectIssueType.objects.get(workspace__slug=slug, project_id=project_id, pk=pk)
        if project_issue_type.is_default:
            return Response(
                {"error": "The default work item type of a project cannot be removed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        project_issue_type.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
