/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React, { cloneElement, useState } from "react";
import { observer } from "mobx-react";
import { Button } from "@makeplane/propel/components/button";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
import { InputField } from "@makeplane/propel/components/input-field";
import { TextAreaField } from "@makeplane/propel/components/text-area-field";
import { Popover, PopoverContent, PopoverTrigger } from "@makeplane/propel/components/popover";
import { AddOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
// local imports
import { useWorklogOperations } from "./helper";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  /** Rendered as the button itself; clicking it opens the time-entry form. */
  customButton?: React.ReactElement<React.ComponentPropsWithoutRef<"button">>;
  disabled?: boolean;
};

const todayISODate = () => new Date().toISOString().slice(0, 10);

export const WorklogActionButton = observer(function WorklogActionButton(props: Props) {
  const { workspaceSlug, projectId, issueId, customButton, disabled = false } = props;
  const { t } = useTranslation();
  // state
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState<string>("");
  const [minutes, setMinutes] = useState<string>("");
  const [loggedDate, setLoggedDate] = useState<string>(todayISODate());
  const [description, setDescription] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  // operations
  const { create } = useWorklogOperations(workspaceSlug, projectId, issueId);

  const resetForm = () => {
    setHours("");
    setMinutes("");
    setLoggedDate(todayISODate());
    setDescription("");
    setError(undefined);
  };

  const handleSubmit = async () => {
    const h = Number.parseFloat(hours) || 0;
    const m = Number.parseFloat(minutes) || 0;
    const totalHours = Math.round((h + m / 60) * 100) / 100;

    if (totalHours <= 0) {
      setError(t("worklog.error.hours_required"));
      return;
    }
    if (totalHours > 24) {
      setError(t("worklog.error.hours_too_large"));
      return;
    }
    if (!loggedDate) {
      setError(t("worklog.error.date_required"));
      return;
    }

    setSubmitting(true);
    try {
      await create({ hours: totalHours, logged_date: loggedDate, description });
      resetForm();
      setOpen(false);
    } catch {
      // toast already shown by the operations helper
    } finally {
      setSubmitting(false);
    }
  };

  const trigger = customButton ? (
    cloneElement(customButton, { disabled })
  ) : (
    <IconButton
      type="button"
      variant="ghost"
      size="sm"
      aria-label={t("worklog.add")}
      disabled={disabled}
      icon={<Icon icon={AddOutline} />}
    />
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent variant="rich" side="bottom" align="start">
        <div className="flex w-80 flex-col gap-3 p-1">
          <div className="flex items-center gap-2">
            <InputField
              size="lg"
              orientation="vertical"
              label={t("worklog.hours")}
              type="number"
              min={0}
              max={24}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="0"
            />
            <InputField
              size="lg"
              orientation="vertical"
              label={t("worklog.minutes")}
              type="number"
              min={0}
              max={59}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              placeholder="0"
            />
          </div>
          <InputField
            size="lg"
            orientation="vertical"
            label={t("worklog.date")}
            type="date"
            max={todayISODate()}
            value={loggedDate}
            onChange={(e) => setLoggedDate(e.target.value)}
          />
          <TextAreaField
            size="lg"
            resize="none"
            autoResize
            maxRows={4}
            label={t("worklog.description")}
            placeholder={t("worklog.description_placeholder")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              stretch="auto"
              label={t("common.cancel")}
              disabled={submitting}
              onClick={() => {
                resetForm();
                setOpen(false);
              }}
            />
            <Button
              type="button"
              variant="primary"
              size="md"
              stretch="auto"
              label={t("worklog.log_time")}
              disabled={submitting}
              onClick={handleSubmit}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
});
