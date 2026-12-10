# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import transaction

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from ..base import BaseAPIView, BaseViewSet
from plane.app.serializers import IssueTypeSerializer, ProjectIssueTypeSerializer
from plane.app.permissions import allow_permission, ROLE
from plane.db.models import Issue, IssueType, Project, ProjectIssueType, Workspace

DEFAULT_ISSUE_TYPE_NAME = "Work Item"


class IssueTypeViewSet(BaseViewSet):
    """Workspace-level management of work item types (e.g. Task, Bug)."""

    serializer_class = IssueTypeSerializer
    model = IssueType

    def get_queryset(self):
        return self.filter_queryset(
            super()
            .get_queryset()
            .filter(workspace__slug=self.kwargs.get("slug"))
            .order_by("-is_default", "level", "name")
        )

    def name_conflict_response(self, slug, name, exclude_pk=None):
        if name and IssueType.objects.filter(workspace__slug=slug, name__iexact=name).exclude(pk=exclude_pk).exists():
            return Response(
                {
                    "error": "A work item type with this name already exists.",
                    "code": "WORK_ITEM_TYPE_NAME_ALREADY_EXISTS",
                },
                status=status.HTTP_409_CONFLICT,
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
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        if conflict := self.name_conflict_response(slug, serializer.validated_data["name"]):
            return conflict
        serializer.save(workspace_id=workspace.id)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def partial_update(self, request, slug, pk):
        issue_type = IssueType.objects.get(workspace__slug=slug, pk=pk)
        serializer = IssueTypeSerializer(issue_type, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        if (
            serializer.validated_data.get("is_active") is False
            and ProjectIssueType.objects.filter(issue_type=issue_type, is_default=True).exists()
        ):
            return Response(
                {"error": "The default work item type cannot be deactivated."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if conflict := self.name_conflict_response(slug, serializer.validated_data.get("name"), exclude_pk=pk):
            return conflict
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def destroy(self, request, slug, pk):
        issue_type = IssueType.objects.get(workspace__slug=slug, pk=pk)
        project_issue_types = ProjectIssueType.objects.filter(issue_type=issue_type)
        if issue_type.is_default or project_issue_types.filter(is_default=True).exists():
            return Response(
                {"error": "The default work item type cannot be deleted."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if Issue.objects.filter(type=issue_type).exists():
            return Response(
                {
                    "error": "A work item type with associated work items cannot be deleted.",
                    "code": "WORK_ITEM_TYPE_HAS_WORK_ITEMS",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Deleting the type only cascades in a background task; the pickers must drop it right away.
        project_issue_types.delete()
        issue_type.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectIssueTypeViewSet(BaseViewSet):
    """The workspace work item types a project uses. Empty until the project enables the feature."""

    serializer_class = ProjectIssueTypeSerializer
    model = ProjectIssueType

    def get_queryset(self):
        return self.filter_queryset(
            super()
            .get_queryset()
            .filter(workspace__slug=self.kwargs.get("slug"))
            .filter(project_id=self.kwargs.get("project_id"))
            .select_related("issue_type")
            .order_by("-is_default", "level", "issue_type__name")
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def list(self, request, slug, project_id):
        return super().list(request, slug, project_id)

    @allow_permission([ROLE.ADMIN])
    def create(self, request, slug, project_id):
        if not ProjectIssueType.objects.filter(project_id=project_id, is_default=True).exists():
            return Response(
                {"error": "Enable work item types in this project first."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = ProjectIssueTypeSerializer(data=request.data, context={"slug": slug})
        if serializer.is_valid():
            serializer.save(project_id=project_id)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission([ROLE.ADMIN])
    def partial_update(self, request, slug, project_id, pk):
        project_issue_type = ProjectIssueType.objects.get(workspace__slug=slug, project_id=project_id, pk=pk)
        serializer = ProjectIssueTypeSerializer(project_issue_type, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            if request.data.get("is_default") is True:
                ProjectIssueType.objects.filter(project_id=project_id).exclude(pk=pk).update(is_default=False)
                serializer.save(is_default=True)
            else:
                serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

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


class ProjectIssueTypeEnableEndpoint(BaseAPIView):
    """Turns work item types on for a project and gives it the workspace's default type."""

    @allow_permission([ROLE.ADMIN])
    def post(self, request, slug, project_id):
        with transaction.atomic():
            # Locked so that two projects enabling at once share one default type.
            workspace = Workspace.objects.select_for_update().get(slug=slug)
            if not ProjectIssueType.objects.filter(project_id=project_id, is_default=True).exists():
                default_type = IssueType.objects.filter(workspace=workspace, is_default=True).first()
                if default_type is None:
                    default_type = IssueType.objects.create(
                        workspace=workspace, name=DEFAULT_ISSUE_TYPE_NAME, is_default=True
                    )
                ProjectIssueType.objects.update_or_create(
                    project_id=project_id, issue_type=default_type, defaults={"is_default": True}
                )
            Project.objects.filter(pk=project_id, workspace=workspace).update(is_issue_type_enabled=True)

        project_issue_types = (
            ProjectIssueType.objects.filter(project_id=project_id)
            .select_related("issue_type")
            .order_by("-is_default", "level", "issue_type__name")
        )
        return Response(ProjectIssueTypeSerializer(project_issue_types, many=True).data, status=status.HTTP_200_OK)
