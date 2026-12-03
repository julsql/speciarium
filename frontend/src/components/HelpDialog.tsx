import { Tokens } from '../design/tokens';
import { Trans, useTranslation } from 'react-i18next';
import { Divider, DoubleFrame, InkButton } from './atoms';
import { UploadIcon } from './UploadIcon';

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(['layout', 'common']);
  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 200,
      background: 'rgba(28,18,8,0.7)', backdropFilter: 'blur(2px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40,
    }}>
      <div onClick={(e) => e.stopPropagation()}>
        <DoubleFrame padding={32} style={{ background: Tokens.paperLight, width: 560, maxWidth: '90vw' }}>
          <h2 style={{
            margin: 0, fontFamily: '"Cormorant Garamond", serif',
            fontSize: 26, fontWeight: 600, marginBottom: 8,
          }}>{t('help.title')}</h2>
          <Divider glyph="❦" style={{ margin: '14px 0 20px' }} />

          <Section title={t('help.import.title')}>
            <p style={{ margin: 0 }}>
              <Trans t={t} i18nKey="help.import.intro" components={{
                icon: (
                  <span aria-label={t('help.import.button')} style={{
                    display: 'inline-flex', verticalAlign: '-3px', padding: '2px 4px', margin: '0 2px',
                    border: `1px solid ${Tokens.inkMuted}`,
                  }}><UploadIcon size={13} /></span>
                ),
              }} />
            </p>
            <FolderExample />
            <p style={{ margin: '8px 0 0' }}>{t('help.import.filename')}</p>
            <p style={{ margin: '4px 0 0', color: Tokens.inkSoft }}>{t('help.import.metadata')}</p>
          </Section>

          <Section title={t('help.filters.title')}>
            {t('help.filters.body')}
          </Section>

          <Section title={t('help.views.title')}>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              {(['especes', 'photos', 'carte'] as const).map((k) => (
                <li key={k}><Trans t={t} i18nKey={`help.views.${k}`} components={{ strong: <strong /> }} /></li>
              ))}
            </ul>
          </Section>

          <Section title={t('help.collections.title')}>
            {t('help.collections.body')}
          </Section>

          <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
            <InkButton onClick={onClose}>{t('common:close')}</InkButton>
          </div>
        </DoubleFrame>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <h3 style={{
        margin: 0, marginBottom: 4,
        fontFamily: '"Cormorant Garamond", serif',
        fontSize: 16, fontWeight: 600, color: Tokens.inkSoft,
      }}>{title}</h3>
      <div style={{ fontSize: 14, lineHeight: 1.45, color: Tokens.ink }}>{children}</div>
    </div>
  );
}

/** Arborescence d'exemple : un niveau par ligne, plus lisible qu'un chemin en ligne. */
function FolderExample() {
  const { t } = useTranslation('layout');
  const rows: [number, string, string][] = [
    [0, '📁', t('help.import.example.country')],
    [1, '📁', t('help.import.example.region')],
    [2, '🖼', t('help.import.example.file')],
  ];
  return (
    <div style={{
      margin: '10px 0 0', padding: '10px 14px',
      background: Tokens.paperDark, border: `1px dotted ${Tokens.inkLight}`,
      fontSize: 14, lineHeight: 1.7,
    }}>
      {rows.map(([depth, icon, label]) => (
        <div key={depth} style={{ paddingLeft: depth * 22, display: 'flex', gap: 8 }}>
          <span aria-hidden="true">{depth > 0 ? '└' : ''}{icon}</span>
          <span style={{ fontStyle: depth === 2 ? 'italic' : 'normal' }}>{label}</span>
        </div>
      ))}
    </div>
  );
}
