import { useState, type CSSProperties, type ReactNode } from 'react';
import { Divider } from './atoms';
import { Tokens } from '../design/tokens';
import { Collections } from '../api/collections';
import { apiErrorMessage } from '../api/client';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import type { CollectionDto } from '../types/api';

export const NOT_EMPTY_ALERT = i18n.t('layout:collections.notEmptyAlert');

const sectionTitle: CSSProperties = {
  margin: 0, marginBottom: 10, fontFamily: '"Cormorant Garamond", serif', fontSize: 18, fontWeight: 600,
  paddingBottom: 6, borderBottom: `1px solid ${Tokens.inkLight}`,
};

function LinkButton({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} style={{
      background: 'transparent', border: 'none', color: danger ? Tokens.oxblood : Tokens.inkSoft,
      fontStyle: 'italic', fontSize: 12, cursor: 'pointer', textDecoration: 'underline', fontFamily: 'inherit',
    }}>{children}</button>
  );
}

export function CollectionsPanel({ collections, currentId, ownerId, readOnly, onChange, onSelect }: {
  collections: CollectionDto[];
  currentId?: number | null;
  ownerId?: number;
  /** Compte témoin : consultation uniquement. */
  readOnly?: boolean;
  onChange: () => void;
  onSelect: (id: number) => Promise<void>;
}) {
  const { t } = useTranslation('layout');
  const [error, setError] = useState<string | null>(null);
  const mine = collections.filter((c) => c.ownerId === ownerId);
  const shared = collections.filter((c) => c.ownerId !== ownerId);

  /** Exécute une action et affiche l'erreur métier renvoyée par l'API. */
  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  const row = (c: CollectionDto, owned: boolean) => (
    <CollectionRow key={c.id} c={c} owned={owned && !readOnly} active={c.id === currentId}
      onSelect={() => run(() => onSelect(c.id))} run={run} />
  );

  return (
    <section>
      <h3 style={sectionTitle}>{t('collections.title')}</h3>
      <div style={{ background: Tokens.paperLight, border: `1px solid ${Tokens.inkLight}`, padding: 14 }}>
        {error && (
          <p role="alert" style={{ color: Tokens.oxblood, fontStyle: 'italic', fontSize: 13, margin: '0 0 8px' }}>
            {error}
          </p>
        )}
        {mine.length === 0 && (
          <div style={{ fontStyle: 'italic', color: Tokens.inkMuted, fontSize: 13 }}>{t('collections.noneOwned')}</div>
        )}
        {mine.map((c) => row(c, true))}
        {!readOnly && (
          <button type="button" onClick={() => {
            const title = window.prompt(t('collections.newPrompt'));
            if (title !== null) run(() => Collections.create(title));
          }} style={{
            width: '100%', padding: 8, marginTop: 8, background: 'transparent',
            border: `1px dashed ${Tokens.inkMuted}`, color: Tokens.inkMuted,
            fontFamily: '"EB Garamond", serif', fontSize: 14, fontStyle: 'italic', cursor: 'pointer',
          }}>{t('collections.newButton')}</button>
        )}

        {shared.length > 0 && (
          <>
            <Divider glyph="·" style={{ margin: '16px 0' }} />
            <div style={{
              fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: Tokens.inkMuted,
              marginBottom: 6, fontFamily: '"Cormorant Garamond", serif',
            }}>{t('collections.sharedWithMe')}</div>
            {shared.map((c) => row(c, false))}
          </>
        )}
      </div>
    </section>
  );
}

function CollectionRow({ c, active, owned, onSelect, run }: {
  c: CollectionDto;
  active: boolean;
  owned: boolean;
  onSelect: () => void;
  run: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const { t } = useTranslation(['layout', 'common']);
  function remove() {
    if (c.photoCount > 0) {
      window.alert(NOT_EMPTY_ALERT);
      return;
    }
    if (window.confirm(t('collections.deleteConfirm'))) run(() => Collections.remove(c.id));
  }

  return (
    <div style={{ padding: '8px 0', borderBottom: `1px dotted ${Tokens.inkLight}`, fontSize: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: active ? 700 : 500 }}>
            {c.title}
            {active && <span style={{ marginLeft: 8, fontSize: 10, color: Tokens.oxblood, letterSpacing: 1 }}>{t('collections.active')}</span>}
            {!owned && c.ownerUsername && (
              <span style={{ marginLeft: 8, fontSize: 11, color: Tokens.inkMuted, fontStyle: 'italic' }}>
                {t('collections.byOwner', { username: c.ownerUsername })}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11.5, color: Tokens.inkMuted }}>
            {t('common:count.species', { count: c.speciesCount })} · {t('common:count.photo', { count: c.photoCount })}
          </div>
        </div>
        {!active && <LinkButton onClick={onSelect}>{t('collections.view')}</LinkButton>}
        {owned && (
          <>
            <LinkButton onClick={() => {
              const next = window.prompt(t('collections.renamePrompt'), c.title);
              if (next !== null && next.trim() !== c.title) run(() => Collections.rename(c.id, next));
            }}>{t('collections.rename')}</LinkButton>
            <LinkButton onClick={() => {
              const username = window.prompt(t('collections.sharePrompt'));
              if (username) run(() => Collections.share(c.id, username.trim()));
            }}>{t('collections.share')}</LinkButton>
            <LinkButton danger onClick={remove}>{t('collections.delete')}</LinkButton>
          </>
        )}
      </div>
      {owned && (
        <div style={{ fontSize: 12, color: Tokens.inkMuted, marginTop: 4 }}>
          {c.members.length === 0 ? <em>{t('collections.noViewers')}</em> : (
            <>
              {t('collections.viewers')}{' '}
              {c.members.map((m) => (
                <span key={m} style={{ marginRight: 8 }}>
                  @{m}
                  <button type="button" aria-label={t('collections.removeMember', { username: m })} onClick={() => {
                    if (window.confirm(t('collections.removeMemberConfirm', { username: m }))) run(() => Collections.removeMember(c.id, m));
                  }} style={{
                    background: 'none', border: 'none', color: Tokens.oxblood, cursor: 'pointer', padding: '0 2px',
                  }}>×</button>
                </span>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
