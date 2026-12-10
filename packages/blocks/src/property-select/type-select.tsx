/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
// plane imports
import { LayerStackOutline } from "@makeplane/propel/icons";
import type { TPaginatedResponse } from "@plane/types";
// local imports
import type { SelectPaginationParams, SelectTooltip, SelectVariant } from "../select/types";
import { Select } from "../select/select";

/** Minimal work item type shape the dropdown needs. */
export type TypeOption = {
  id: string;
  name: string;
  isEpic?: boolean;
};

/** Id for the "No type" clear option — an empty string maps back to `null`/`undefined` via `id || undefined`. */
const CLEAR_OPTION_ID = "";

export type TypeSelectProps = {
  /** Fetches lazily, once per open — the client resolves the project's enabled work item types. */
  getValues: (params: SelectPaginationParams) => Promise<TPaginatedResponse<TypeOption[]>>;
  /** Selected work item type as a full object, or `null` when none. */
  value: TypeOption | null;
  /** Emits the next selected work item type id (empty string clears the selection). */
  onChange: (id: string) => void;
  variant: SelectVariant;
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  onClose?: () => void;
  className?: string;
  /** Pins a "No type" row to the top of the list; selecting it emits an empty string. Defaults to `true`. */
  clearable?: boolean;
  clearLabel?: string;
  tooltip?: SelectTooltip;
  tabIndex?: number;
  testId?: string;
};

/**
 * Presentational, data-source-agnostic work item type picker built on the generic single-select
 * `Select`. The client supplies `getValues` (bound to the project's enabled work item types), the
 * selected `value` object, and an `onChange` that persists the chosen id.
 */
export function TypeSelect(props: TypeSelectProps) {
  const {
    getValues,
    value,
    onChange,
    disabled = false,
    placeholder = "",
    searchPlaceholder = "Search types...",
    onClose,
    variant,
    className,
    clearable = true,
    clearLabel,
    tooltip,
    tabIndex,
    testId,
  } = props;

  const resolvedClearLabel = clearLabel ?? (placeholder || "No type");
  const clearOption = useMemo<TypeOption>(
    () => ({ id: CLEAR_OPTION_ID, name: resolvedClearLabel }),
    [resolvedClearLabel]
  );

  return (
    <Select<TypeOption>
      infinite
      getValues={getValues}
      value={value}
      onChange={onChange}
      disabled={disabled}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      onClose={onClose}
      headerItems={clearable ? [clearOption] : undefined}
      getOptionValue={(type) => type.id}
      getOptionLabel={(type) => type.name}
      getOptionIcon={() => <LayerStackOutline className="size-4 shrink-0 text-primary" />}
    >
      <Select.Trigger<TypeOption>
        disabled={disabled}
        variant={variant}
        tabIndex={tabIndex}
        className={className}
        prependIcon={<LayerStackOutline />}
        label={(types) => types[0]?.name ?? placeholder}
        tooltip={tooltip}
        data-testid={testId}
      >
        {(types) => {
          const selected = types[0];
          const label = selected?.name ?? placeholder;
          return (
            <>{(!!selected || !!placeholder) && <span className="min-w-0 grow truncate text-left">{label}</span>}</>
          );
        }}
      </Select.Trigger>
    </Select>
  );
}
