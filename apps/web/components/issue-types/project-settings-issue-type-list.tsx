/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import useSWR, { mutate } from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Badge } from "@makeplane/propel/components/badge";
import { Button } from "@makeplane/propel/components/button";
import { Checkbox } from "@makeplane/propel/components/checkbox";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
import { InputField } from "@makeplane/propel/components/input-field";
import { Switch } from "@makeplane/propel/components/switch";
import { DeleteOutline, LayerStackOutline } from "@makeplane/propel/icons";
import { setPromiseToast, setToast } from "@plane/blocks/toast";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { Loader } from "@plane/blocks/skeleton";
import type { TIssueType } from "@plane/types";
// components
import { SettingsBoxedControlItem } from "@/components/settings/boxed-control-item";
// services
import { issueTypeService } from "@/services/issue-type.service";

type Props = {
  workspaceSlug: string;
  projectId: string;
  disabled?: boolean;
};

const workspaceTypesKey = (workspaceSlug: string) => `WORKSPACE_ISSUE_TYPES_${workspaceSlug}`;
const projectTypesKey = (workspaceSlug: string, projectId: string) =>
  `PROJECT_ISSUE_TYPES_${workspaceSlug}_${projectId}`;

export function ProjectSettingsIssueTypeList(props: Props) {
  const { workspaceSlug, projectId, disabled = false } = props;
  const { t } = useTranslation();
  // state
  const [newName, setNewName] = useState("");
  const [newIsEpic, setNewIsEpic] = useState(false);
  const [creating, setCreating] = useState(false);
  const [typeToDelete, setTypeToDelete] = useState<TIssueType | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: workspaceTypes, isLoading } = useSWR(workspaceTypesKey(workspaceSlug), () =>
    issueTypeService.getWorkspaceIssueTypes(workspaceSlug)
  );
  const { data: projectTypes } = useSWR(projectTypesKey(workspaceSlug, projectId), () =>
    issueTypeService.getProjectIssueTypes(workspaceSlug, projectId)
  );

  const revalidate = () => {
    mutate(workspaceTypesKey(workspaceSlug));
    mutate(projectTypesKey(workspaceSlug, projectId));
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const createdType = await issueTypeService.createWorkspaceIssueType(workspaceSlug, {
        name,
        is_epic: newIsEpic,
      });
      await issueTypeService.enableProjectIssueType(workspaceSlug, projectId, createdType.id);
      setNewName("");
      setNewIsEpic(false);
      revalidate();
      setToast({
        type: "success",
        title: t("common.toast.success"),
        message: t("work_item_types.create.toast.success.message"),
      });
    } catch {
      setToast({
        type: "error",
        title: t("common.toast.error"),
        message: t("work_item_types.create.toast.error.message.default"),
      });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleEnabled = (issueType: TIssueType, enabled: boolean) => {
    const projectIssueType = projectTypes?.find((pit) => pit.issue_type === issueType.id);
    const promise = enabled
      ? issueTypeService.enableProjectIssueType(workspaceSlug, projectId, issueType.id)
      : projectIssueType
        ? issueTypeService.disableProjectIssueType(workspaceSlug, projectId, projectIssueType.id)
        : Promise.resolve();
    const action = enabled ? t("common.actions.enable") : t("common.actions.disable");

    setPromiseToast(promise.then(revalidate), {
      loading: t("work_item_types.enable_disable.toast.loading", { action, name: issueType.name }),
      success: {
        title: t("common.toast.success"),
        message: () => t("work_item_types.enable_disable.toast.success.message", { action, name: issueType.name }),
      },
      error: {
        title: t("common.toast.error"),
        message: () => t("work_item_types.enable_disable.toast.error.message", { action }),
      },
    });
  };

  const handleConfirmDelete = async () => {
    if (!typeToDelete) return;
    setDeleting(true);
    try {
      await issueTypeService.deleteWorkspaceIssueType(workspaceSlug, typeToDelete.id);
      revalidate();
      setTypeToDelete(null);
      setToast({
        type: "success",
        title: t("common.toast.success"),
        message: t("work_item_types.settings.item_delete_confirmation.toast.success.message"),
      });
    } catch {
      setToast({
        type: "error",
        title: t("common.toast.error"),
        message: t("work_item_types.settings.item_delete_confirmation.toast.error.message"),
      });
    } finally {
      setDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <Loader className="flex flex-col gap-3">
        <Loader.Item height="64px" width="100%" />
        <Loader.Item height="64px" width="100%" />
      </Loader>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!disabled && (
        <div className="flex items-end gap-2 rounded-lg border border-subtle bg-layer-2 p-4">
          <InputField
            size="lg"
            orientation="vertical"
            label={t("work_item_types.create_update.form.name.placeholder")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("work_item_types.create_update.form.name.placeholder")}
          />
          <label className="mb-2 flex items-center gap-2 text-body-sm-regular text-secondary">
            <Checkbox checked={newIsEpic} onCheckedChange={(checked) => setNewIsEpic(checked === true)} />
            {t("work_item_types.create_update.form.is_epic.label")}
          </label>
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            disabled={!newName.trim() || creating}
            onClick={handleCreate}
            label={t("work_item_types.create.button")}
          />
        </div>
      )}

      {(workspaceTypes ?? []).map((issueType) => {
        const projectIssueType = projectTypes?.find((pit) => pit.issue_type === issueType.id);
        const enabled = Boolean(projectIssueType);
        return (
          <SettingsBoxedControlItem
            key={issueType.id}
            icon={<Icon icon={LayerStackOutline} />}
            title={issueType.name}
            titleAccessory={
              <div className="flex items-center gap-1.5">
                {issueType.is_epic && <Badge variant="neutral" size="xs" label={t("common.epic")} />}
                {issueType.is_default && <Badge variant="brand" size="xs" label={t("common.default")} />}
              </div>
            }
            description={issueType.description || undefined}
            control={
              <div className="flex items-center gap-3">
                <Switch
                  size="sm"
                  checked={enabled}
                  onCheckedChange={(checked) => handleToggleEnabled(issueType, checked)}
                  disabled={disabled || issueType.is_default}
                  aria-label={enabled ? t("common.actions.disable") : t("common.actions.enable")}
                />
                {!issueType.is_default && !disabled && (
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t("common.actions.delete")}
                    icon={<Icon icon={DeleteOutline} />}
                    onClick={() => setTypeToDelete(issueType)}
                  />
                )}
              </div>
            }
          />
        );
      })}

      <ConfirmDialog
        isOpen={!!typeToDelete}
        handleClose={() => setTypeToDelete(null)}
        handleSubmit={handleConfirmDelete}
        isSubmitting={deleting}
        title={t("work_item_types.settings.item_delete_confirmation.title")}
        content={<>{t("work_item_types.settings.item_delete_confirmation.description")}</>}
      />
    </div>
  );
}
