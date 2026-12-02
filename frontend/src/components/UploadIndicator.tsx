import { useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { Tokens } from '../design/tokens';
import { DoubleFrame, InkButton } from './atoms';
import { useBackgroundUpload, type UploadState } from '../hooks/useBackgroundUpload';
import type { UploadErrorItem } from '../api/uploads';
import { canCancel } from '../upload/cancel';

const toastStyle = (border: string): CSSProperties => ({
  position: 'fixed', bottom: 16, right: 16, zIndex: 1000,
  width: 300, maxHeight: '60vh', overflowY: 'auto', padding: 12,
  background: Tokens.paperLight,
  border: `1px solid ${border}`,
  boxShadow: '0 6px 20px rgba(0,0,0,0.2)',
});
const titleStyle = (color: string): CSSProperties => ({
  fontFamily: '"Cormorant Garamond", serif', fontSize: 14, fontWeight: 600, color,
  display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8,
});
const noteStyle: CSSProperties = { fontSize: 12, color: Tokens.inkMuted, fontStyle: 'italic', marginTop: 4 };

/**
 * Pastille de progression de l'import en arrière-plan, modale de confirmation
 * et toast final (compteurs + échecs par image).
 */
export function UploadIndicator() {
  const { t } = useTranslation(['layout', 'common']);
  const { state, confirm, cancel, cancelUpload, reset, pickFolder } = useBackgroundUpload();

  if (state.stage === 'idle') return null;

  const pct = state.total > 0 ? Math.min(100, (state.current / state.total) * 100) : 0;

  return (
    <>
      {(state.stage === 'scanning' || state.stage === 'uploading') && (
        <div role="status" style={toastStyle(Tokens.inkMuted)}>
          <div style={{ ...titleStyle(Tokens.inkSoft), fontSize: 13, marginBottom: 4 }}>
            <span>{t('upload.inProgress')}</span>
            <span style={{ fontFamily: '"JetBrains Mono", monospace', fontWeight: 400 }}>
              {t('upload.counter', { current: state.current, total: state.total })}
            </span>
          </div>
          <div style={{ fontSize: 12, color: Tokens.inkMuted, fontStyle: 'italic', marginBottom: 8 }}>
            {phaseLabel(state)}
          </div>
          <div style={{ height: 6, background: Tokens.paperDark, border: `1px solid ${Tokens.inkLight}` }}>
            <div style={{
              width: `${pct}%`, height: '100%',
              background: Tokens.ink, transition: 'width 200ms',
            }} />
          </div>
          <Failures state={state} />
          <CancelControl state={state} onCancel={cancelUpload} />
          {state.interrupted && !state.cancelling && (
            <>
              <p style={{ ...noteStyle, color: Tokens.oxblood, fontStyle: 'normal' }}>
                {t('upload.interrupted')}
              </p>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                {state.collectionId != null && (
                  <InkButton onClick={() => pickFolder(state.collectionId!)}>{t('upload.reimport')}</InkButton>
                )}
                <InkButton variant="outline" onClick={reset}>{t('common:close')}</InkButton>
              </div>
            </>
          )}
        </div>
      )}

      {state.stage === 'confirm' && state.pending && (
        <div onClick={cancel} style={{
          position: 'fixed', inset: 0, zIndex: 1100,
          background: 'rgba(28,18,8,0.7)', backdropFilter: 'blur(2px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40,
        }}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true"
            aria-labelledby="upload-confirm-title">
            <DoubleFrame padding={28} style={{
              background: Tokens.paperLight, minWidth: 420, maxWidth: 560,
            }}>
              <h2 id="upload-confirm-title" style={{
                margin: 0, fontFamily: '"Cormorant Garamond", serif',
                fontSize: 22, fontWeight: 600, marginBottom: 14,
              }}>{t('upload.confirmTitle')}</h2>
              {state.pending.rootCount > 0 && (
                <p style={{ margin: '0 0 10px', color: Tokens.oxblood, fontSize: 13 }}>
                  {t('upload.rootIgnored', { count: state.pending.rootCount })}
                </p>
              )}
              <p style={{ margin: '0 0 14px', color: Tokens.ink, fontSize: 14 }}>
                {confirmMessage(state.pending.summary)}
              </p>
              <p style={{
                margin: '0 0 14px', color: Tokens.inkMuted, fontSize: 12, fontStyle: 'italic',
              }}>
                {t('upload.backgroundNote')}
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <InkButton onClick={confirm}>{t('upload.start')}</InkButton>
                <InkButton variant="outline" onClick={() => void cancelUpload()}>
                  {t('upload.cancel.button')}
                </InkButton>
              </div>
            </DoubleFrame>
          </div>
        </div>
      )}

      {state.stage === 'done' && (
        <div role="status" style={toastStyle(Tokens.forest)}>
          <Title color={Tokens.forest} onClose={reset}>{t('upload.doneTitle')}</Title>
          <ResultCounts state={state} />
          <Failures state={state} />
        </div>
      )}

      {state.stage === 'cancelled' && (
        <div role="status" style={toastStyle(Tokens.inkMuted)}>
          <Title color={Tokens.inkSoft} onClose={reset}>{t('upload.cancel.done')}</Title>
        </div>
      )}

      {state.stage === 'error' && (
        <div role="alert" style={toastStyle(Tokens.oxblood)}>
          <Title color={Tokens.oxblood} onClose={reset}>{t('upload.errorTitle')}</Title>
          <div style={noteStyle}>{state.error ?? t('upload.error.unknown')}</div>
          <ResultCounts state={state} />
          <Failures state={state} />
        </div>
      )}
    </>
  );
}

/** « Annuler l'import » avec confirmation en ligne (pas de window.confirm). */
function CancelControl({ state, onCancel }: { state: UploadState; onCancel: () => Promise<void> }) {
  const { t } = useTranslation(['layout', 'common']);
  const [confirming, setConfirming] = useState(false);
  const message = state.cancelError
    ? <p role="alert" style={{ ...noteStyle, color: Tokens.oxblood, fontStyle: 'normal' }}>{state.cancelError}</p>
    : null;
  if (state.cancelling) {
    return <p style={noteStyle}>{t('upload.cancel.inProgress')}</p>;
  }
  if (!canCancel(state)) return message;
  if (!confirming) {
    return (
      <>
        {message}
        <div style={{ marginTop: 8 }}>
          <InkButton variant="outline" onClick={() => setConfirming(true)}>{t('upload.cancel.button')}</InkButton>
        </div>
      </>
    );
  }
  return (
    <div role="group" aria-label={t('upload.cancel.button')} style={{ marginTop: 8 }}>
      <p style={{ ...noteStyle, color: Tokens.ink, fontStyle: 'normal' }}>{t('upload.cancel.question')}</p>
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
        <InkButton onClick={() => { setConfirming(false); void onCancel(); }}>{t('upload.cancel.yes')}</InkButton>
        <InkButton variant="outline" onClick={() => setConfirming(false)}>{t('upload.cancel.no')}</InkButton>
      </div>
    </div>
  );
}

function Title({ color, onClose, children }: { color: string; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation('common');
  return (
    <div style={titleStyle(color)}>
      <span>{children}</span>
      <button type="button" onClick={onClose} aria-label={t('close')} title={t('close')} style={{
        background: 'none', border: 'none', cursor: 'pointer', color: Tokens.inkMuted, fontSize: 16, padding: 0,
      }}>×</button>
    </div>
  );
}

function phaseLabel(state: UploadState): string {
  switch (state.phase) {
    case 'cleaning': return i18n.t('layout:upload.stage.cleaning');
    case 'analysing': return i18n.t('layout:upload.stage.analysing');
    case 'sending':
      return state.batches
        ? i18n.t('layout:upload.stage.sendingBatch', {
          sent: Math.min(state.batches.sent + 1, state.batches.total), total: state.batches.total,
        })
        : i18n.t('layout:upload.stage.sending');
    default:
      // `finalizing` = finalisation demandée ; elle ne s'applique qu'une fois toutes les images traitées
      return state.status?.status === 'finalizing' && state.status.processed >= state.status.total
        ? i18n.t('layout:upload.stage.finalizing')
        : i18n.t('layout:upload.stage.processing');
  }
}

function ResultCounts({ state }: { state: UploadState }) {
  const { t } = useTranslation('layout');
  const s = state.status;
  if (!s) return null;
  const lines = [
    s.added > 0 && t('upload.result.added', { count: s.added }),
    s.changed > 0 && t('upload.result.changed', { count: s.changed }),
    s.deleted > 0 && t('upload.result.deleted', { count: s.deleted }),
  ].filter((l): l is string => !!l);
  if (lines.length === 0 && failureCount(state) === 0) {
    return <div style={noteStyle}>{t('upload.result.nothing')}</div>;
  }
  return (
    <ul style={{ ...noteStyle, margin: '4px 0 0', paddingLeft: 16 }}>
      {lines.map((l) => <li key={l}>{l}</li>)}
    </ul>
  );
}

function failureCount(state: UploadState): number {
  return (state.status?.failed ?? 0) + (state.clientErrors?.length ?? 0);
}

function Failures({ state }: { state: UploadState }) {
  const { t } = useTranslation('layout');
  const count = failureCount(state);
  if (count === 0) return null;
  const errors: UploadErrorItem[] = [...(state.clientErrors ?? []), ...(state.status?.errors ?? [])];
  return (
    <details style={{ marginTop: 6, fontSize: 12, color: Tokens.oxblood }}>
      <summary style={{ cursor: 'pointer' }}>{t('upload.failed', { count })}</summary>
      <ul style={{ margin: '4px 0 0', paddingLeft: 16, color: Tokens.inkSoft }}>
        {errors.map((e, i) => (
          <li key={`${e.path}-${i}`} style={{ wordBreak: 'break-word' }}>
            {t('upload.errorItem', { path: e.path, message: e.message })}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function confirmMessage(summary: { added: number; changed: number; removed: number }) {
  const parts: string[] = [];
  if (summary.added > 0) parts.push(i18n.t('layout:upload.action.add', { count: summary.added }));
  if (summary.changed > 0) parts.push(i18n.t('layout:upload.action.change', { count: summary.changed }));
  if (summary.removed > 0) parts.push(i18n.t('layout:upload.action.remove', { count: summary.removed }));
  return parts.length === 1
    ? i18n.t('layout:upload.confirmQuestion', { actions: parts[0] })
    : i18n.t('layout:upload.confirmQuestionMany', {
      actions: parts.slice(0, -1).join(', '), last: parts[parts.length - 1],
    });
}
