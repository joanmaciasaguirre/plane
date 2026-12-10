/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type { IExportServiceResponse, TIssueWorklogReport, TIssueWorklogReportGroupBy } from "@plane/types";
import { APIService } from "@/services/api.service";

export type TWorklogReportParams = {
  group_by: TIssueWorklogReportGroupBy;
  start_date?: string;
  end_date?: string;
  project_id?: string; // workspace-level report only
};

export type TWorklogExportPayload = {
  provider: "csv" | "xlsx" | "json";
  project: string[];
  multiple?: boolean;
};

export class WorklogReportService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getProjectWorklogReport(
    workspaceSlug: string,
    projectId: string,
    params: TWorklogReportParams
  ): Promise<TIssueWorklogReport> {
    return this.get(`/api/workspaces/${workspaceSlug}/projects/${projectId}/worklogs/report/`, { params })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getWorkspaceWorklogReport(workspaceSlug: string, params: TWorklogReportParams): Promise<TIssueWorklogReport> {
    return this.get(`/api/workspaces/${workspaceSlug}/worklogs/report/`, { params })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async exportWorklogs(workspaceSlug: string, data: TWorklogExportPayload): Promise<{ message: string }> {
    return this.post(`/api/workspaces/${workspaceSlug}/export-worklogs/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getWorklogExports(workspaceSlug: string, cursor: string, perPage: number): Promise<IExportServiceResponse> {
    return this.get(`/api/workspaces/${workspaceSlug}/export-worklogs/`, {
      params: { cursor, per_page: perPage },
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
