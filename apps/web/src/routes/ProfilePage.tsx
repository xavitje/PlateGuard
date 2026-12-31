import { AVATAR_EMOJIS, AVATAR_SIZE } from '@plateguard/contracts';
import { SUPPORTED_LOCALES, type Locale } from '@plateguard/i18n';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { button, input, panel, primary, SaveError } from '../admin/ui';
import { Avatar, squareAvatar } from '../components/Avatar';
import { segmentItem, segmentTrack } from '../components/segment';
import { rememberLocale } from '../i18n';
import { useClient, useMe, useSession } from '../service/ServiceProvider';
import { workspaces, WORKSPACE_PATH } from '../shell/home';
import { startTour } from '../shell/Tour';
import { PageTitle } from '../shell/TabsLayout';
import { applyTheme, storedTheme, THEMES, type Theme } from '../theme';

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const me = useMe().data;
  const { signOut } = useSession();
  const navigate = useNavigate();
  // A shift session holds one location: another one means signing in there, with the PIN for there.
  const switchTo = (slug: string) => {
    signOut();
    void navigate(`/login?location=${encodeURIComponent(slug)}`);
  };
  const places = workspaces(me?.locations[0]?.permissions ?? []);
  const choose = (code: Locale) => {
    rememberLocale(code);
    void i18n.changeLanguage(code);
  };
  const [theme, setTheme] = useState(storedTheme);
  const chooseTheme = (th: Theme) => {
    applyTheme(th);
    setTheme(th);
  };

  const row =
    'flex min-h-[72px] w-full items-center justify-between gap-3 border-t border-line px-6 py-2.5 text-left text-ink no-underline hover:bg-hover';
  const heading = 'px-6 pt-6 pb-4 text-[22px] font-bold';
  const item = (title: string, hint: string) => (
    <>
      <span className="grid">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-soft">{hint}</span>
      </span>
      <span aria-hidden className="text-soft">
        ›
      </span>
    </>
  );

  return (
    <>
      <PageTitle>{t('profile:title')}</PageTitle>
      <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {me && (
          <AvatarPicker name={me.user.name} avatar={me.user.avatar} place={me.locations[0]?.name} />
        )}

        <div className="grid gap-5">
          {places.length > 1 && (
            <section className={`${panel} overflow-hidden`}>
              <h2 className={heading}>{t('profile:workplace')}</h2>
              <nav aria-label={t('profile:workplace')}>
                {places.map((w) => (
                  <Link key={w} to={WORKSPACE_PATH[w]} className={row}>
                    {item(t(`profile:places.${w}.name`), t(`profile:places.${w}.hint`))}
                  </Link>
                ))}
              </nav>
            </section>
          )}
          {me && me.elsewhere.length > 0 && (
            <section className={`${panel} overflow-hidden`}>
              <h2 className={heading}>{t('profile:otherLocations')}</h2>
              <nav aria-label={t('profile:otherLocations')}>
                {me.elsewhere.map((l) => (
                  <button key={l.id} type="button" className={row} onClick={() => switchTo(l.slug)}>
                    {item(l.name, t('profile:switchHint'))}
                  </button>
                ))}
              </nav>
            </section>
          )}
        </div>

        <div className="grid gap-5">
          <section className={`${panel} grid gap-7 p-6`}>
            <div className="grid gap-2">
              <h2 className="font-semibold">{t('profile:appearance')}</h2>
              <div role="radiogroup" aria-label={t('profile:appearance')} className={segmentTrack}>
                {THEMES.map((th) => (
                  <button
                    key={th}
                    type="button"
                    role="radio"
                    aria-checked={theme === th}
                    onClick={() => chooseTheme(th)}
                    className={segmentItem(theme === th)}
                  >
                    {t(`profile:themes.${th}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-2">
              <label htmlFor="profile-language" className="font-semibold">
                {t('profile:language')}
              </label>
              <select
                id="profile-language"
                className={input}
                value={i18n.language}
                onChange={(e) => choose(e.target.value as Locale)}
              >
                {SUPPORTED_LOCALES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
              <p className="text-sm text-soft">{t('profile:languageNote')}</p>
            </div>
            <div className="grid justify-items-start gap-2">
              <button type="button" onClick={startTour} className={button}>
                {t('tour:open')}
              </button>
              <p className="text-sm text-soft">{t('tour:openHint')}</p>
            </div>
          </section>
          <div className="grid gap-3">
            <button className={`${primary} min-h-16 text-[19px]!`} type="button" onClick={signOut}>
              {t('profile:switchUser')}
            </button>
            <button className={`${button} min-h-16 text-[19px]!`} type="button" onClick={signOut}>
              {t('profile:signOut')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

const MAX_UPLOAD_MB = 5;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Your own picture on the profile button: a photo, an emoji, or your initials. Saved at once. */
function AvatarPicker({ name, avatar, place }: { name: string; avatar: string; place?: string }) {
  const { t } = useTranslation();
  const client = useClient();
  const qc = useQueryClient();
  const [fileError, setFileError] = useState<'type' | 'size' | 'read' | null>(null);
  const save = useMutation({
    mutationFn: (next: string) => client.setAvatar({ avatar: next }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });
  const pick = (next: string) => {
    setFileError(null);
    save.mutate(next);
  };
  const shown = save.isPending ? save.variables : avatar;

  return (
    <section className={`${panel} overflow-hidden`}>
      <div className="grid justify-items-center gap-4 bg-green px-6 py-10 text-center text-on-green">
        <Avatar name={name} avatar={shown} className="size-[140px] rounded-full text-[48px]" />
        <div>
          <p className="text-[32px] leading-tight font-bold tracking-[-0.02em]">{name}</p>
          <p className="text-on-green-soft">{place}</p>
        </div>
      </div>
      <div className="grid gap-4 p-6">
        <h2 className="font-semibold">{t('profile:avatar.title')}</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label className={`${button} inline-flex cursor-pointer items-center`}>
            {t('profile:avatar.upload')}
            <input
              type="file"
              accept={IMAGE_TYPES.join(',')}
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (!IMAGE_TYPES.includes(file.type)) return setFileError('type');
                if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return setFileError('size');
                try {
                  pick(await squareAvatar(file));
                } catch {
                  setFileError('read');
                }
              }}
            />
          </label>
          {shown && (
            <button type="button" className={button} onClick={() => pick('')}>
              {t('profile:avatar.initials')}
            </button>
          )}
        </div>
        <p className="text-sm text-soft">
          {t('profile:avatar.hint', { size: AVATAR_SIZE, mb: MAX_UPLOAD_MB })}
        </p>
        {fileError && (
          <p role="alert" className="text-sm font-medium text-red">
            {t(`profile:avatar.errors.${fileError}`, { mb: MAX_UPLOAD_MB })}
          </p>
        )}
        <SaveError error={save.error} />
        <div
          role="radiogroup"
          aria-label={t('profile:avatar.emoji')}
          className="flex flex-wrap gap-1.5"
        >
          {AVATAR_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={shown === e}
              aria-label={e}
              onClick={() => pick(e)}
              className={`press grid size-11 place-items-center rounded-[10px] border text-[22px] ${
                shown === e ? 'border-brand-ink bg-brand-soft' : 'border-line hover:bg-hover'
              }`}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
