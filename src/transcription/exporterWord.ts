// ===== Export Word (.docx) d'une transcription — bibliothèque « docx » (npm install docx) =====
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  BorderStyle,
  Footer,
  PageNumber
} from 'docx';
import type { TranscriptionRecord, TranscriptionExportOptions } from '../types';

export const MODELES_PAGE = {
  note: 'Note',
  'compte-rendu': 'Compte rendu',
  lettre: 'Lettre'
} as const;

const mmss = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const dureeTxt = (s: number) =>
  s >= 60 ? `${Math.floor(s / 60)} min ${s % 60 ? (s % 60) + ' s' : ''}`.trim() : `${s} s`;

// Découpe un texte en paragraphes lisibles : respecte les retours à la ligne, sinon regroupe les phrases par 3
export function paragraphes(texte?: string | null): string[] {
  const blocs = String(texte || '')
    .split(/\n{1,}/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (blocs.length > 1) return blocs;
  const phrases = (blocs[0] || '').match(/[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g) || [];
  const res: string[] = [];
  for (let i = 0; i < phrases.length; i += 3) {
    res.push(phrases.slice(i, i + 3).join('').trim());
  }
  return res.filter(Boolean);
}

// t = { nom, texte, segments, duree_s, langue, created_at } ; options = { modele, police, taille, couleur }
export async function construireWord(
  t: Pick<TranscriptionRecord, 'nom' | 'texte' | 'segments' | 'duree_s' | 'langue' | 'created_at'>,
  options: Partial<TranscriptionExportOptions> = {}
) {
  const modele = options.modele || 'note';
  const police = options.police || 'Calibri';
  const taille = (options.taille || 11) * 2;
  const couleur = (options.couleur || '1A5CFF').replace('#', '');
  const titre = t.nom || 'Transcription audio';
  const date = new Date(t.created_at || Date.now()).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const corps = (txt: string, extra: Record<string, any> = {}) =>
    new Paragraph({
      spacing: { after: 160, line: 300 },
      alignment: AlignmentType.LEFT,
      children: [new TextRun({ text: txt, font: police, size: taille })],
      ...extra
    });
  const enfants: Paragraph[] = [];

  if (modele === 'lettre') {
    enfants.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { after: 300 },
        children: [new TextRun({ text: date, font: police, size: taille })]
      })
    );
    enfants.push(
      new Paragraph({
        spacing: { after: 240 },
        children: [
          new TextRun({ text: 'Objet : ', bold: true, font: police, size: taille }),
          new TextRun({ text: titre, font: police, size: taille })
        ]
      })
    );
  } else {
    enfants.push(
      new Paragraph({
        spacing: { after: 100 },
        children: [new TextRun({ text: titre, bold: true, font: police, size: 40, color: couleur })]
      })
    );
    const meta = [
      date,
      t.duree_s ? `Durée : ${dureeTxt(Math.round(t.duree_s))}` : null,
      t.langue ? `Langue : ${t.langue.toUpperCase()}` : null
    ]
      .filter(Boolean)
      .join('  ·  ');
    enfants.push(
      new Paragraph({
        spacing: { after: 240 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 6, color: couleur, space: 6 }
        },
        children: [new TextRun({ text: meta, font: police, size: 20, color: '666666' })]
      })
    );
  }
  if (t.segments && t.segments.length && modele !== 'lettre') {
    for (const s of t.segments) {
      enfants.push(
        new Paragraph({
          spacing: { before: 120, after: 40 },
          keepNext: true,
          children: [
            new TextRun({
              text: `Locuteur ${s.locuteur}`,
              bold: true,
              font: police,
              size: taille,
              color: couleur
            }),
            ...(typeof s.debut === 'number'
              ? [
                  new TextRun({
                    text: `   ${mmss(s.debut)}`,
                    font: police,
                    size: 18,
                    color: '888888'
                  })
                ]
              : [])
          ]
        })
      );
      enfants.push(corps(s.texte));
    }
  } else {
    for (const p of paragraphes(t.texte)) enfants.push(corps(p));
  }
  const doc = new Document({
    creator: 'Visorax Studio',
    title: titre,
    sections: [
      {
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    children: ['Page ', PageNumber.CURRENT],
                    font: police,
                    size: 18,
                    color: '888888'
                  })
                ]
              })
            ]
          })
        },
        children: enfants
      }
    ]
  });
  return doc;
}
// Dans le navigateur : const blob = await Packer.toBlob(await construireWord(t, options)); puis téléchargement
export { Packer };
