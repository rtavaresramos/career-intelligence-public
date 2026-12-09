import { Button, Checkbox, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@personal-platform/ui';
import { useId } from 'react';
import type { Profile } from '../domain/profile.ts';
import {
  currencyLabel,
  profileSalaryError,
  readLegacySalary,
  readLegacyWork,
  SALARY_CURRENCIES,
  SALARY_PERIODS,
  suggestSalaryCurrencies,
  WORK_MODALITIES,
  type SalaryPreference,
  type WorkPreference,
} from '../domain/profile-preferences.ts';

const emptyWork: WorkPreference = { location: '', modalities: [] };
const emptySalary: SalaryPreference = { minimum: '', maximum: '', currency: '', period: '' };
const labelClass = 'grid gap-1.5 text-sm font-medium text-foreground';

export function ProfilePreferenceFields({ profile, setProfile, cv }: {
  profile: Profile;
  setProfile: (profile: Profile) => void;
  cv: string;
}) {
  const fieldId = useId();
  const work = profile.workPreference ?? readLegacyWork(profile.locationFilter);
  const salary = profile.salaryPreference ?? readLegacySalary(profile.salaryRange);
  const background = [profile.experience, profile.education, cv].join('\n');
  const { suggested, options } = suggestSalaryCurrencies(work.location || profile.locationFilter, background);
  const currencyOrder = [...new Set([suggested, ...options, ...SALARY_CURRENCIES].filter(Boolean))];
  const error = profileSalaryError(profile);

  function setWork(next: WorkPreference) {
    setProfile({ ...profile, workPreference: next, locationFilter: '' });
  }

  function setSalary(change: Partial<SalaryPreference>) {
    setProfile({
      ...profile,
      salaryRange: '',
      salaryPreference: { ...salary, ...change },
    });
  }

  function setAmount(field: 'minimum' | 'maximum', value: string) {
    setSalary({ [field]: value, currency: salary.currency || (value ? suggested : '') });
  }

  return (
    <div className="grid gap-5">
      {profile.locationFilter && !profile.workPreference && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>Previously saved location and modality: {profile.locationFilter}</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => setWork(emptyWork)}>Clear saved location and modality</Button>
        </div>
      )}
      <label className={labelClass}>
        City or region
        <Input value={work.location} maxLength={160} placeholder="E.g.: Berlin, Germany"
          onChange={(event) => setWork({ ...work, location: event.target.value })} />
      </label>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium text-foreground">Work modalities</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-3">
          {WORK_MODALITIES.map(([mode, label]) => (
            <label key={mode} className="flex items-center gap-2 text-sm text-foreground">
              <Checkbox
                checked={work.modalities.includes(mode)}
                onCheckedChange={(checked) => setWork({
                  ...work,
                  modalities: checked === true
                    ? [...work.modalities, mode]
                    : work.modalities.filter((value) => value !== mode),
                })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium text-foreground">Salary range</legend>
        {profile.salaryRange && !profile.salaryPreference && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>Previously saved range: {profile.salaryRange}</span>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSalary(emptySalary)}>Clear saved range</Button>
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <label className={labelClass}>
            Minimum value
            <Input inputMode="decimal" maxLength={15} placeholder="E.g.: 70000" value={salary.minimum}
              aria-invalid={Boolean(error)}
              onChange={(event) => setAmount('minimum', event.target.value)} />
          </label>
          <label className={labelClass}>
            Maximum value (optional)
            <Input inputMode="decimal" maxLength={15} value={salary.maximum}
              aria-invalid={Boolean(error)}
              onChange={(event) => setAmount('maximum', event.target.value)} />
          </label>
          <div className={labelClass}>
            <label htmlFor={`${fieldId}-currency`}>Currency</label>
            <Select value={salary.currency} onValueChange={(currency) => setSalary({ currency })}>
              <SelectTrigger id={`${fieldId}-currency`} className="w-full">
                <SelectValue placeholder={suggested ? `Suggestion: ${suggested}` : 'Select currency'} />
              </SelectTrigger>
              <SelectContent position="popper">
                {currencyOrder.map((code) => <SelectItem key={code} value={code}>{currencyLabel(code)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className={labelClass}>
            <label htmlFor={`${fieldId}-period`}>Period</label>
            <Select value={salary.period} onValueChange={(period) => setSalary({ period: period as SalaryPreference['period'] })}>
              <SelectTrigger id={`${fieldId}-period`} className="w-full">
                <SelectValue placeholder="Select period" />
              </SelectTrigger>
              <SelectContent position="popper">
                {SALARY_PERIODS.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        {error && <p role="status" className="text-sm text-destructive">{error}</p>}
      </fieldset>
    </div>
  );
}
