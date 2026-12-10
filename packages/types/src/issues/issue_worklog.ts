/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IUserLite } from "../users";

export type TIssueWorklogEditableFields = {
  hours: string; // decimal, e.g. "2.50" - serialized as a string by DRF's DecimalField
  logged_date: string; // ISO date, e.g. "2026-12-10"
  description: string;
};

export type TIssueWorklog = TIssueWorklogEditableFields & {
  id: string;
  issue: string;
  project: string;
  workspace: string;
  logged_by: string;
  logged_by_detail: IUserLite;
  created_by: string;
  created_by_detail: IUserLite;
  created_at: string;
  updated_at: string;
};

export type TIssueWorklogMap = {
  [worklog_id: string]: TIssueWorklog;
};

export type TIssueWorklogIdMap = {
  [issue_id: string]: string[];
};

export type TIssueWorklogReportGroupBy = "user" | "day" | "issue";

export type TIssueWorklogReportRow = {
  key: string;
  total_hours: number;
};

export type TIssueWorklogReportUserDetail = {
  id: string;
  display_name: string;
  first_name: string;
  last_name: string;
  avatar: string;
};

export type TIssueWorklogReportIssueDetail = {
  id: string;
  name: string;
  sequence_id: number;
  project_id: string;
  project__identifier: string;
};

export type TIssueWorklogReport = {
  group_by: TIssueWorklogReportGroupBy;
  data: TIssueWorklogReportRow[];
  details: TIssueWorklogReportUserDetail[] | TIssueWorklogReportIssueDetail[];
};
