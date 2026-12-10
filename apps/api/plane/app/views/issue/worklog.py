# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third Party imports
from rest_framework.response import Response
from rest_framework import status

# Module imports
from .. import BaseViewSet
from plane.app.serializers import IssueWorklogSerializer
from plane.app.permissions import allow_permission, ROLE
from plane.db.models import IssueWorklog, Issue

# Only these are client-writable; workspace/project/issue/logged_by and the
# audit fields are set by the server.
WORKLOG_WRITABLE_FIELDS = ("hours", "description", "logged_date")


class IssueWorklogViewSet(BaseViewSet):
    serializer_class = IssueWorklogSerializer
    model = IssueWorklog

    filterset_fields = ["issue__id", "workspace__id", "logged_by__id"]

    def get_queryset(self):
        return self.filter_queryset(
            super()
            .get_queryset()
            .filter(workspace__slug=self.kwargs.get("slug"))
            .filter(project_id=self.kwargs.get("project_id"))
            .filter(issue_id=self.kwargs.get("issue_id"), issue__project_id=self.kwargs.get("project_id"))
            .filter(
                project__project_projectmember__member=self.request.user,
                project__project_projectmember__is_active=True,
            )
            .select_related("project", "workspace", "issue", "logged_by", "created_by")
            .distinct()
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def list(self, request, slug, project_id, issue_id):
        return super().list(request, slug, project_id, issue_id)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def retrieve(self, request, slug, project_id, issue_id, pk):
        return super().retrieve(request, slug, project_id, issue_id, pk)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def create(self, request, slug, project_id, issue_id):
        # SECURITY: bind the issue to the URL workspace + project. `allow_permission` only
        # checks that the caller is a member of `project_id`, never that `issue_id` lives in
        # it — a bare pk lookup would let any project member log time against an issue in
        # another project/workspace (see the identical note in IssueCommentViewSet.create).
        issue = Issue.objects.filter(pk=issue_id, workspace__slug=slug, project_id=project_id).first()
        if issue is None:
            return Response({"error": "Issue not found"}, status=status.HTTP_404_NOT_FOUND)

        # Only an assignee of the work item may log time against it - there is no
        # admin/member override by design (time tracking is meant to reflect who actually
        # did the work).
        if not issue.assignees.filter(id=request.user.id).exists():
            return Response(
                {"error": "Only an assignee of this work item can log time against it."},
                status=status.HTTP_403_FORBIDDEN,
            )

        data = {key: request.data[key] for key in WORKLOG_WRITABLE_FIELDS if key in request.data}
        serializer = IssueWorklogSerializer(data=data)
        if serializer.is_valid():
            serializer.save(
                project_id=project_id,
                issue_id=issue_id,
                logged_by=request.user,
                created_by=request.user,
            )
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission(allowed_roles=[ROLE.ADMIN], creator=True, model=IssueWorklog)
    def partial_update(self, request, slug, project_id, issue_id, pk):
        issue_worklog = IssueWorklog.objects.get(
            workspace__slug=slug, project_id=project_id, issue_id=issue_id, issue__project_id=project_id, pk=pk
        )
        data = {key: request.data[key] for key in WORKLOG_WRITABLE_FIELDS if key in request.data}
        serializer = IssueWorklogSerializer(issue_worklog, data=data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission(allowed_roles=[ROLE.ADMIN], creator=True, model=IssueWorklog)
    def destroy(self, request, slug, project_id, issue_id, pk):
        issue_worklog = IssueWorklog.objects.get(
            workspace__slug=slug, project_id=project_id, issue_id=issue_id, issue__project_id=project_id, pk=pk
        )
        issue_worklog.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
