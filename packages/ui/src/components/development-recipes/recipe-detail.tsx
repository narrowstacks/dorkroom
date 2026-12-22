import {
  calculatePushPull,
  type DevelopmentCombinationView,
  formatTemperatureWithUnit,
  getKnownCombinationDilution,
  getRecipeAgitation,
  isFilmDevOrgUrl,
} from '@dorkroom/logic';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTemperature } from '../../contexts/temperature-context';
import { PushPullAlert } from '../push-pull-alert';
import { CollapsibleSection } from '../ui/collapsible-section';
import { Tag } from '../ui/tag';
import { RecipeAboutSections } from './recipe-about-sections';
import { DetailRow, formatTime } from './recipe-detail-shared';
import { VolumeMixer } from './volume-mixer';

interface DevelopmentRecipeDetailProps {
  view: DevelopmentCombinationView;
}

/**
 * Render detailed information for a development recipe: its combination, film,
 * developer, notes and tags, as previewed in the shared recipe and filmdev dialogs.
 */
export function DevelopmentRecipeDetail({
  view,
}: DevelopmentRecipeDetailProps) {
  const { combination, film, developer } = view;
  const { unit } = useTemperature();
  const [isVolumeMixerExpanded, setIsVolumeMixerExpanded] = useState(true);

  // Calculate pushPull from film box speed if available, otherwise use stored value
  const pushPull = film?.isoSpeed
    ? calculatePushPull(combination.shootingIso, film.isoSpeed)
    : (combination.pushPull ?? 0);

  // Get dilution label for volume mixer
  const dilution = getKnownCombinationDilution(combination, developer);
  const dilutionLabel = dilution ?? 'Not known';

  return (
    <div className="space-y-5 text-sm">
      {/* Push/pull alert */}
      <PushPullAlert
        shootingIso={combination.shootingIso}
        pushPull={pushPull}
      />

      <div className="space-y-3 rounded-xl border border-secondary bg-border-muted p-4">
        <DetailRow
          label="Development time"
          value={formatTime(combination.timeMinutes)}
        />
        <DetailRow
          label="Temperature"
          value={
            formatTemperatureWithUnit(
              combination.temperatureF,
              combination.temperatureC,
              unit
            ).text
          }
        />
        <DetailRow label="Dilution" value={dilutionLabel} />
        <DetailRow
          label="Agitation"
          value={getRecipeAgitation(view) ?? 'Not in source'}
        />
        <DetailRow label="ISO" value={combination.shootingIso} />
        <DetailRow label="Push/Pull" value={pushPull} />
        {combination.tags && combination.tags.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 text-xs text-tertiary">
            {combination.tags.map((tag: string) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
          </div>
        )}
      </div>

      {combination.notes && (
        <div className="rounded-xl border border-secondary bg-border-muted p-4 text-secondary">
          <div className="text-xs uppercase tracking-wide text-muted">
            Notes
          </div>
          <p className="mt-2 leading-relaxed">{combination.notes}</p>
        </div>
      )}

      {combination.infoSource && (
        <a
          href={combination.infoSource}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-xs text-tertiary underline-offset-4 hover:text-primary hover:underline"
        >
          <ExternalLink className="size-3" />{' '}
          {isFilmDevOrgUrl(combination.infoSource)
            ? 'View on FilmDev.org'
            : 'View source'}
        </a>
      )}

      {/* Volume Mixer section */}
      <CollapsibleSection
        title="Volume Mixer"
        subtitle={dilutionLabel}
        isExpanded={isVolumeMixerExpanded}
        onToggle={() => setIsVolumeMixerExpanded(!isVolumeMixerExpanded)}
      >
        {dilution === null ? (
          <p className="text-secondary">
            This recipe's dilution is no longer listed, so there is nothing to
            mix from.
          </p>
        ) : (
          <VolumeMixer dilutionString={dilution} />
        )}
      </CollapsibleSection>

      <RecipeAboutSections view={view} className="space-y-5" />
    </div>
  );
}
