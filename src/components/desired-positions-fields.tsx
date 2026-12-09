import { Button, Input, Popover, PopoverAnchor, PopoverContent } from '@personal-platform/ui';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { findJobTitles } from '../domain/job-title-catalog.ts';
import { withDesiredPositions, type Profile } from '../domain/profile.ts';

export function DesiredPositionsFields({ profile, setProfile, suggestion }: {
  profile: Profile;
  setProfile: (profile: Profile) => void;
  suggestion?: string;
}) {
  const listId = useId();
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [filter, setFilter] = useState('');
  const firstOption = useRef<HTMLButtonElement>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pendingFocus = useRef<number | null>(null);
  const rows = profile.targetRoles?.length ? profile.targetRoles : [profile.targetRole];

  useLayoutEffect(() => {
    if (pendingFocus.current === null) return;
    inputRefs.current[pendingFocus.current]?.focus();
    pendingFocus.current = null;
  }, [rows.length]);

  function setRow(index: number, value: string) {
    setProfile(withDesiredPositions(profile, rows.map((row, rowIndex) => rowIndex === index ? value : row)));
  }

  const groups = findJobTitles(filter);
  const firstTitle = groups[0]?.titles[0];

  function openOptions(index: number) {
    setFilter('');
    setOpenRow(index);
  }

  const hasSuggestion = suggestion && !rows.some((row) => row.trim().toLowerCase() === suggestion.toLowerCase());
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium text-foreground">Desired positions</legend>
      {rows.map((value, index) => (
        <div className="flex min-w-0 items-start gap-2" key={index}>
          <Popover open={openRow === index} onOpenChange={(open) => {
            if (open) openOptions(index);
            else setOpenRow((current) => current === index ? null : current);
          }}>
            <PopoverAnchor asChild>
              <Input
                className="min-w-0 flex-1"
                ref={(element) => { inputRefs.current[index] = element; }}
                aria-label={`Desired position ${index + 1}`}
                aria-haspopup="dialog"
                aria-expanded={openRow === index}
                aria-controls={openRow === index ? `${listId}-${index}` : undefined}
                value={value}
                maxLength={160}
                placeholder="E.g.: AI Engineer"
                onClick={() => openOptions(index)}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowDown') return;
                  event.preventDefault();
                  if (openRow === index) firstOption.current?.focus();
                  else openOptions(index);
                }}
                onChange={(event) => {
                  setOpenRow(index);
                  setFilter(event.target.value);
                  setRow(index, event.target.value);
                }}
              />
            </PopoverAnchor>
            <PopoverContent
              id={`${listId}-${index}`}
              aria-label="Position suggestions"
              align="start"
              className="z-[calc(var(--platform-z-modal,90)+1)] grid max-h-[min(16rem,var(--radix-popover-content-available-height))] w-[var(--radix-popover-trigger-width)] gap-1 overflow-y-auto p-1"
              onKeyDown={(event) => {
                if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
                const index = buttons.findIndex((button) => button === document.activeElement);
                const next = index + (event.key === 'ArrowDown' ? 1 : -1);
                if (next < 0 || next >= buttons.length) return;
                event.preventDefault();
                buttons[next].focus();
              }}
              onOpenAutoFocus={(event) => event.preventDefault()}
              onCloseAutoFocus={(event) => event.preventDefault()}
              onInteractOutside={(event) => {
                if (event.target === inputRefs.current[index]) event.preventDefault();
              }}
            >
              {groups.length ? groups.map(({ label, titles }) => (
                <div key={label} role="group" aria-label={label} className="grid gap-1">
                  <p className="px-2 pt-1 text-xs font-medium text-muted-foreground">{label}</p>
                  {titles.map((role) => (
                    <Button
                      key={role}
                      ref={role === firstTitle ? firstOption : undefined}
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-auto min-h-8 justify-start whitespace-normal text-left"
                      onClick={() => {
                        setRow(index, role);
                        setOpenRow(null);
                        inputRefs.current[index]?.focus();
                      }}
                    >{role}</Button>
                  ))}
                </div>
              )) : <p className="p-2 text-sm text-muted-foreground">You can use the typed title.</p>}
            </PopoverContent>
          </Popover>
          {rows.length > 1 && (
            <Button type="button" variant="ghost" size="sm" aria-label={`Remove position ${index + 1}`} onClick={() => {
              setOpenRow(null);
              pendingFocus.current = Math.min(index, rows.length - 2);
              setProfile(withDesiredPositions(profile, rows.filter((_, rowIndex) => rowIndex !== index)));
            }}>Remove</Button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="glass" size="sm" disabled={rows.length >= 20} onClick={() => {
          pendingFocus.current = rows.length;
          setProfile(withDesiredPositions(profile, [...rows, '']));
        }}>Add position</Button>
        {hasSuggestion && (rows.length < 20 || rows.some((row) => !row.trim())) && (
          <>
            <span className="text-sm text-muted-foreground">Suggestion from resume</span>
            <Button type="button" variant="glass" size="sm" onClick={() => {
              const empty = rows.findIndex((row) => !row.trim());
              if (empty >= 0) setRow(empty, suggestion);
              else setProfile(withDesiredPositions(profile, [...rows, suggestion]));
            }}>{suggestion}</Button>
          </>
        )}
      </div>
    </fieldset>
  );
}
