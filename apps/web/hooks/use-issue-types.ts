/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import useSWR from "swr";
// services
import { issueTypeService } from "@/services/issue-type.service";

export const workspaceIssueTypesKey = (workspaceSlug: string) => `WORKSPACE_ISSUE_TYPES_${workspaceSlug}`;

export const projectIssueTypesKey = (workspaceSlug: string, projectId: string) =>
  `PROJECT_ISSUE_TYPES_${workspaceSlug}_${projectId}`;

export const useWorkspaceIssueTypes = (workspaceSlug: string | undefined) =>
  useSWR(workspaceSlug ? workspaceIssueTypesKey(workspaceSlug) : null, () =>
    issueTypeService.getWorkspaceIssueTypes(workspaceSlug!)
  );

/** The work item types a project uses; an empty list means the project has not enabled the feature. */
export const useProjectIssueTypes = (workspaceSlug: string | undefined, projectId: string | null | undefined) =>
  useSWR(workspaceSlug && projectId ? projectIssueTypesKey(workspaceSlug, projectId) : null, () =>
    issueTypeService.getProjectIssueTypes(workspaceSlug!, projectId!)
  );
