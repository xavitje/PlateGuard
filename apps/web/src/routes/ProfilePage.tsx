import { AVATAR_EMOJIS, AVATAR_SIZE } from '@plateguard/contracts';
import { SUPPORTED_LOCALES, type Locale } from '@plateguard/i18n';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { button, input, SaveError } from '../admin/ui';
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
    'flex min-h-12 w-full items-center justify-between border-b border-line py-3 text-left text-base last:border-b-0';

  return (
    <>
      <PageTitle>{t('profile:title')}</PageTitle>
      {me && (
        <p className="mx-1.5 mb-2 text-sm text-soft">
          {t('profile:signedInAs', { name: me.user.name })} · {me.locations[0]?.name}
        </p>
      )}

      {me && <AvatarPicker name={me.user.name} avatar={me.user.avatar} />}

      <h2 className="mx-1.5 mt-4 mb-2 text-sm font-semibold tracking-normal text-soft">
        {t('profile:appearance')}
      </h2>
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

      <label
        htmlFor="profile-language"
        className="mx-1.5 mt-4 mb-2 block text-sm font-semibold tracking-normal text-soft"
      >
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
      <p className="mx-1.5 mt-2 text-sm text-soft">{t('profile:languageNote')}</p>

      {places.length > 1 && (
        // From a laptop up the sidebar already lists these places.
        <div className="lg:hidden">
          <h2 className="mx-1.5 mt-4 mb-2 text-sm font-semibold tracking-normal text-soft">
            {t('profile:workplace')}
          </h2>
          <nav
            aria-label={t('profile:workplace')}
            className="rounded-[16px] bg-card px-3.5 shadow-card"
          >
            {places.map((w) => (
              <Link key={w} to={WORKSPACE_PATH[w]} className={`${row} text-ink no-underline`}>
                <span className="grid">
                  {t(`profile:places.${w}.name`)}
                  <span className="text-sm text-soft">{t(`profile:places.${w}.hint`)}</span>
                </span>
                <span aria-hidden className="text-soft">
                  ›
                </span>
              </Link>
            ))}
          </nav>
        </div>
      )}

      {me && me.elsewhere.length > 0 && (
        <>
          <h2 className="mx-1.5 mt-4 mb-2 text-sm font-semibold tracking-normal text-soft">
            {t('profile:otherLocations')}
          </h2>
          <nav
            aria-label={t('profile:otherLocations')}
            className="rounded-[16px] bg-card px-3.5 shadow-card"
          >
            {me.elsewhere.map((l) => (
              <button key={l.id} type="button" className={row} onClick={() => switchTo(l.slug)}>
                <span className="grid">
                  {l.name}
                  <span className="text-sm text-soft">{t('profile:switchHint')}</span>
                </span>
                <span aria-hidden className="text-soft">
                  ›
                </span>
              </button>
            ))}
          </nav>
        </>
      )}

      <section className="mt-4 rounded-[16px] bg-card px-3.5 shadow-card">
        <button type="button" onClick={startTour} className={row}>
          <span className="grid">
            {t('tour:open')}
            <span className="text-sm text-soft">{t('tour:openHint')}</span>
          </span>
          <span aria-hidden className="text-soft">
            ›
          </span>
        </button>
      </section>

      <section className="mt-4 rounded-[16px] bg-card px-3.5 shadow-card">
        <button className={row} type="button" onClick={signOut}>
          {t('profile:switchUser')}
        </button>
        <button className={`${row} text-red`} type="button" onClick={signOut}>
          {t('profile:signOut')}
        </button>
      </section>
    </>
  );
}

const MAX_UPLOAD_MB = 5;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Your own picture on the profile button: a photo, an emoji, or your initials. Saved at once. */
function AvatarPicker({ name, avatar }: { name: string; avatar: string }) {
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
    <>
      <h2 className="mx-1.5 mt-4 mb-2 text-sm font-semibold tracking-normal text-soft">
        {t('profile:avatar.title')}
      </h2>
      <section className="grid gap-3 rounded-[16px] bg-card p-3.5 shadow-card">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={name} avatar={shown} className="size-16 rounded-[16px] text-[22px]" />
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
                shown === e ? 'border-brand bg-brand-soft' : 'border-line hover:bg-mist'
              }`}
            >
              {e}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
