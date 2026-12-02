import { useState, type CSSProperties, type ReactNode } from 'react';
import { Divider } from './atoms';
import { Tokens } from '../design/tokens';
import { Collections } from '../api/collections';
import { apiErrorMessage } from '../api/client';
import { countLabel } from '../lib/plural';
import type { CollectionDto } from '../types/api';

export const NOT_EMPTY_ALERT =
  'Avant de supprimer cette collection, veuillez d’abord retirer toutes les photos qu’elle contient.\n\n'
  + 'Pour tout supprimer en une seule fois, importez un dossier ne contenant aucune image.\n'
  + '⚠️ Attention : le dossier ne doit pas être totalement vide, sinon le navigateur ne pourra pas le détecter.';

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
      <h3 style={sectionTitle}>Mes collections</h3>
      <div style={{ background: Tokens.paperLight, border: `1px solid ${Tokens.inkLight}`, padding: 14 }}>
        {error && (
          <p role="alert" style={{ color: Tokens.oxblood, fontStyle: 'italic', fontSize: 13, margin: '0 0 8px' }}>
            {error}
          </p>
        )}
        {mine.length === 0 && (
          <div style={{ fontStyle: 'italic', color: Tokens.inkMuted, fontSize: 13 }}>Aucune collection à toi.</div>
        )}
        {mine.map((c) => row(c, true))}
        {!readOnly && (
          <button type="button" onClick={() => {
            const title = window.prompt('Nom de la nouvelle collection ?');
            if (title !== null) run(() => Collections.create(title));
          }} style={{
            width: '100%', padding: 8, marginTop: 8, background: 'transparent',
            border: `1px dashed ${Tokens.inkMuted}`, color: Tokens.inkMuted,
            fontFamily: '"EB Garamond", serif', fontSize: 14, fontStyle: 'italic', cursor: 'pointer',
          }}>+ nouvelle collection</button>
        )}

        {shared.length > 0 && (
          <>
            <Divider glyph="·" style={{ margin: '16px 0' }} />
            <div style={{
              fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: Tokens.inkMuted,
              marginBottom: 6, fontFamily: '"Cormorant Garamond", serif',
            }}>Partagées avec moi</div>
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
  function remove() {
    if (c.photoCount > 0) {
      window.alert(NOT_EMPTY_ALERT);
      return;
    }
    if (window.confirm('Supprimer cette collection ?')) run(() => Collections.remove(c.id));
  }

  return (
    <div style={{ padding: '8px 0', borderBottom: `1px dotted ${Tokens.inkLight}`, fontSize: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: active ? 700 : 500 }}>
            {c.title}
            {active && <span style={{ marginLeft: 8, fontSize: 10, color: Tokens.oxblood, letterSpacing: 1 }}>ACTIVE</span>}
            {!owned && c.ownerUsername && (
              <span style={{ marginLeft: 8, fontSize: 11, color: Tokens.inkMuted, fontStyle: 'italic' }}>
                par @{c.ownerUsername}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11.5, color: Tokens.inkMuted }}>
            {countLabel(c.speciesCount, 'espèce')} · {countLabel(c.photoCount, 'photo')}
          </div>
        </div>
        {!active && <LinkButton onClick={onSelect}>Voir</LinkButton>}
        {owned && (
          <>
            <LinkButton onClick={() => {
              const next = window.prompt('Nouveau nom ?', c.title);
              if (next !== null && next.trim() !== c.title) run(() => Collections.rename(c.id, next));
            }}>Renommer</LinkButton>
            <LinkButton onClick={() => {
              const username = window.prompt('Nom d’utilisateur à inviter ?');
              if (username) run(() => Collections.share(c.id, username.trim()));
            }}>Partager</LinkButton>
            <LinkButton danger onClick={remove}>Supprimer</LinkButton>
          </>
        )}
      </div>
      {owned && (
        <div style={{ fontSize: 12, color: Tokens.inkMuted, marginTop: 4 }}>
          {c.members.length === 0 ? <em>Aucun spectateur</em> : (
            <>
              Spectateurs :{' '}
              {c.members.map((m) => (
                <span key={m} style={{ marginRight: 8 }}>
                  @{m}
                  <button type="button" aria-label={`Retirer @${m}`} onClick={() => {
                    if (window.confirm(`Supprimer @${m} ?`)) run(() => Collections.removeMember(c.id, m));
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
