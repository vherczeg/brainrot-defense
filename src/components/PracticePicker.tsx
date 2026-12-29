import { useCallback, useState, type FormEvent } from 'react';
import { useGameController } from '../app/ControllerContext';
import { chapterOfWave } from '../game/domain/chapters';
import { FIRST_MULTIVERSE_WAVE, TOTAL_WAVES, type PlayerProfile } from '../game/domain/types';
import { getWaveForProfile } from '../game/domain/waves';
import { t } from '../localization';
import { Icon } from './Icon';
import { Modal } from './Modal';

function rangeFor(wave: number) {
  const sectionStart = wave < FIRST_MULTIVERSE_WAVE ? 1 : FIRST_MULTIVERSE_WAVE;
  const size = wave < FIRST_MULTIVERSE_WAVE ? 10 : 20;
  const first = sectionStart + Math.floor((wave - sectionStart) / size) * size;
  return { first, last: first + size - 1 };
}

export function PracticePicker({
  profile,
  selectedWave,
}: {
  profile: PlayerProfile;
  selectedWave: number | null;
}) {
  const controller = useGameController();
  const close = useCallback(() => controller.closeModal(), [controller]);
  const lastCompleted = profile.completedWaves.length;
  const [selected, setSelected] = useState(selectedWave ?? lastCompleted);
  const [jump, setJump] = useState(String(selectedWave ?? lastCompleted));
  const [invalidJump, setInvalidJump] = useState(false);
  const range = rangeFor(selected);
  const multiverse = selected >= FIRST_MULTIVERSE_WAVE;
  const sectionStart = multiverse ? FIRST_MULTIVERSE_WAVE : 1;
  const sectionEnd = multiverse ? lastCompleted : Math.min(lastCompleted, TOTAL_WAVES);
  const visibleEnd = Math.min(range.last, sectionEnd);
  const ranges = [];
  for (let wave = sectionStart; wave <= sectionEnd; wave = rangeFor(wave).last + 1) {
    const group = rangeFor(wave);
    ranges.push({ ...group, last: Math.min(group.last, sectionEnd) });
  }
  const waves = Array.from(
    { length: visibleEnd - range.first + 1 },
    (_, index) => range.first + index,
  );

  const choose = (waveId: number) => {
    setSelected(waveId);
    setJump(String(waveId));
    setInvalidJump(false);
  };
  const submitJump = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const waveId = Number(jump);
    if (!profile.completedWaves.includes(waveId)) {
      setInvalidJump(true);
      return;
    }
    choose(waveId);
  };

  return (
    <Modal title={t('practiceTitle')} size="large" onClose={close} testId="practice-picker">
      <div className="practice-picker">
        <div className="practice-picker__filters">
          {lastCompleted >= FIRST_MULTIVERSE_WAVE ? (
            <div className="practice-picker__sections" aria-label={t('practiceSectionLabel')}>
              <button
                type="button"
                className="button button--soft"
                aria-pressed={!multiverse}
                onClick={() => choose(TOTAL_WAVES)}
              >
                {t('practiceCampaign')}
              </button>
              <button
                type="button"
                className="button button--soft"
                aria-pressed={multiverse}
                onClick={() => choose(lastCompleted)}
              >
                {t('multiverseShort')}
              </button>
            </div>
          ) : null}
          <label>
            {t('practiceRange')}
            <select
              value={range.first}
              onChange={(event) => {
                const first = Number(event.currentTarget.value);
                choose(Math.min(rangeFor(first).last, sectionEnd));
              }}
            >
              {ranges.map(({ first, last }) => {
                const chapter = chapterOfWave(first);
                return (
                  <option key={first} value={first}>
                    {first}–{last}
                    {chapter ? ` · ${chapter.nameHu}` : ''}
                  </option>
                );
              })}
            </select>
          </label>
          <form onSubmit={submitJump}>
            <label>
              {t('practiceNumber')}
              <span className="practice-picker__jump">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{1,3}"
                  required
                  value={jump}
                  aria-invalid={invalidJump}
                  onChange={(event) => {
                    setJump(event.currentTarget.value);
                    setInvalidJump(false);
                  }}
                />
                <button type="submit" className="button button--soft">
                  {t('practiceJump')}
                </button>
              </span>
            </label>
          </form>
          {invalidJump ? <p role="alert">{t('practiceInvalid', { max: lastCompleted })}</p> : null}
        </div>

        <div className="practice-picker__results">
          <div className="practice-picker__grid" aria-label={t('practiceCompleted')}>
            {waves.map((waveId) => (
              <button
                key={waveId}
                type="button"
                className="button button--soft"
                data-testid={`practice-wave-${waveId}`}
                aria-label={t('waveLabel', { wave: waveId })}
                aria-pressed={waveId === selected}
                data-autofocus={waveId === selected ? true : undefined}
                onClick={() => choose(waveId)}
              >
                {waveId}
              </button>
            ))}
          </div>
          <div className="practice-picker__selection">
            <div>
              <strong>{t('waveLabel', { wave: selected })}</strong>
              <p>{getWaveForProfile(profile.profileId, selected)?.nameHu}</p>
            </div>
            <button
              type="button"
              className="button button--primary"
              data-testid="practice-start"
              onClick={() => controller.enterGame(selected)}
            >
              <Icon name="play" size={18} />
              {t('practiceStart')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
