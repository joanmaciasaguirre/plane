/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TIssueTypeEditableFields = {
  name: string;
  description: string;
  logo_props: Record<string, unknown>;
  is_epic: boolean;
  is_active: boolean;
  level: number;
};

export type TIssueType = TIssueTypeEditableFields & {
  id: string;
  workspace: string;
  is_default: boolean;
};

export type TIssueTypeMap = {
  [issue_type_id: string]: TIssueType;
};

export type TProjectIssueTypeEditableFields = {
  level: number;
  is_default: boolean;
};

export type TProjectIssueType = TProjectIssueTypeEditableFields & {
  id: string;
  project: string;
  issue_type: string;
  issue_type_detail: TIssueType;
};
