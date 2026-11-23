import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Image as ImageIcon,
  Video,
  Mic,
  Music,
  Copy,
  Check,
  RotateCcw,
  ArrowRight
} from 'lucide-react';

export type AssistantMediaType = 'image' | 'video' | 'audio' | 'musique';

interface PromptAssistantModalProps {
  isOpen: boolean;
  initialType: AssistantMediaType;
  isVideoTypeLocked?: boolean;
  onClose: () => void;
  onApplyPrompt: (type: AssistantMediaType, promptText: string) => void;
}

interface ImageFormState {
  sujet: string;
  style: string;
  ambiance: string;
  cadrage: string;
  couleurs: string;
  aEviter: string;
}

interface VideoFormState {
  sujet: string;
  action: string;
  decor: string;
  lumiere: string;
  camera: string;
  style: string;
}

interface AudioFormState {
  format: string;
  publicCible: string;
  accroche: string;
  details: string;
  appelAction: string;
  ton: string;
}

interface MusiqueFormState {
  genre: string;
  ambiance: string;
  tempo: string;
  instruments: string;
  voix: string;
  usage: string;
}

interface PromptExample<T> {
  titre: string;
  prompt: string;
  form: T;
}

const IMAGE_STYLE_OPTIONS = [
  'Photo réaliste',
  'Illustration moderne',
  'Rendu 3D soigné',
  'Affiche publicitaire',
  'Logo minimaliste'
];

const IMAGE_AMBIANCE_OPTIONS = [
  'Lumière dorée naturelle',
  'Studio propre et lumineux',
  'Néon moderne contrasté',
  'Luxe sobre et sombre',
  'Coloré et festif'
];

const IMAGE_CADRAGE_OPTIONS = [
  'Gros plan sur le produit',
  'Plan moyen centré',
  'Vue large aérée',
  'Vue de dessus (flatlay)'
];

const IMAGE_EXAMPLES: PromptExample<ImageFormState>[] = [
  {
    titre: 'Flacon cosmétique studio',
    prompt:
      'Flacon de sérum doré posé sur une pierre naturelle beige avec des gouttes d’eau, photo réaliste, studio propre et lumineux, gros plan sur le produit, tons beiges, or et blanc pur, sans texte ni filigrane.',
    form: {
      sujet: 'Flacon de sérum doré posé sur une pierre naturelle beige',
      style: 'Photo réaliste',
      ambiance: 'Studio propre et lumineux',
      cadrage: 'Gros plan sur le produit',
      couleurs: 'Beige, or et blanc pur',
      aEviter: 'Sans texte ni filigrane'
    }
  },
  {
    titre: 'Affiche événement concert',
    prompt:
      'Affiche de festival de musique afrobeats avec scène illuminée et foule festive en silhouette, affiche publicitaire, néon moderne contrasté, vue large aérée, bleu nuit, or soleil et magenta, sans fautes ni éléments flous.',
    form: {
      sujet: 'Scène illuminée de festival afrobeats avec texte SOIRÉE LIVE SAMEDI 20H',
      style: 'Affiche publicitaire',
      ambiance: 'Néon moderne contrasté',
      cadrage: 'Vue large aérée',
      couleurs: 'Bleu nuit, or et magenta',
      aEviter: 'Éléments flous'
    }
  },
  {
    titre: 'Plat gastronomique appétissant',
    prompt:
      'Assiette de poisson braisé doré accompagné d’alloco et de légumes frais sur table en bois, photo réaliste, lumière dorée naturelle, vue de dessus (flatlay), tons chauds dorés et vert frais, sans mains ni couverts coupés.',
    form: {
      sujet: 'Assiette de poisson braisé doré avec alloco et légumes frais',
      style: 'Photo réaliste',
      ambiance: 'Lumière dorée naturelle',
      cadrage: 'Vue de dessus (flatlay)',
      couleurs: 'Tons chauds dorés et vert frais',
      aEviter: 'Mains coupées'
    }
  },
  {
    titre: 'Logo boutique moderne',
    prompt:
      'Emblème géométrique d’une feuille stylisée intégrée à une goutte d’or pour une marque de beauté naturelle, logo minimaliste, studio propre et lumineux, plan moyen centré, vert émeraude et or sur fond crème, sans dégradé complexe.',
    form: {
      sujet: 'Emblème feuille stylisée et goutte d’or pour marque beauté',
      style: 'Logo minimaliste',
      ambiance: 'Studio propre et lumineux',
      cadrage: 'Plan moyen centré',
      couleurs: 'Vert émeraude, or et fond crème',
      aEviter: 'Dégradés complexes ou ombres lourdes'
    }
  },
  {
    titre: 'Portrait mode wax studio',
    prompt:
      'Mannequin africaine élégante portant une veste structurée en pagne wax contemporain, photo réaliste, luxe sobre et sombre, plan moyen centré, bleu cobalt, ocre et noir profond, sans arrière-plan encombré.',
    form: {
      sujet: 'Mannequin élégante portant une veste en pagne wax contemporain',
      style: 'Photo réaliste',
      ambiance: 'Luxe sobre et sombre',
      cadrage: 'Plan moyen centré',
      couleurs: 'Bleu cobalt, ocre et noir profond',
      aEviter: 'Arrière-plan encombré'
    }
  },
  {
    titre: 'Icône 3D application mobile',
    prompt:
      'Trophée brillant entouré d’étoiles flottantes sur un piédestal arrondi, rendu 3D soigné, coloré et festif, plan moyen centré, bleu électrique, violet et or brillant, sans fond chargé.',
    form: {
      sujet: 'Trophée brillant avec étoiles flottantes sur piédestal arrondi',
      style: 'Rendu 3D soigné',
      ambiance: 'Coloré et festif',
      cadrage: 'Plan moyen centré',
      couleurs: 'Bleu électrique, violet et or',
      aEviter: 'Fond chargé'
    }
  }
];

const VIDEO_LUMIERE_OPTIONS = [
  'Lumière dorée du soleil',
  'Studio propre et lumineux',
  'Néon moderne nocturne',
  'Soleil naturel de midi',
  'Éclairage cinématique contrasté'
];

const VIDEO_CAMERA_OPTIONS = [
  'Travelling lent vers le sujet',
  'Plan fixe stable',
  'Plan drone aérien fluide',
  'Gros plan progressif',
  'Mouvement fluide autour du sujet'
];

const VIDEO_STYLE_OPTIONS = [
  'Cinématique réaliste',
  'Publicité produit haut de gamme',
  'Documentaire authentique',
  'Animation 3D moderne',
  'Rendu chaud et vibrant'
];

const AUDIO_FORMAT_OPTIONS = [
  'Publicité WhatsApp / TikTok',
  'Narration vidéo promo',
  'Message d’accueil client',
  'Annonce d’événement',
  'Tutoriel ou explication'
];

const AUDIO_TON_OPTIONS = [
  'Chaleureux et dynamique',
  'Professionnel et posé',
  'Enthousiaste et énergique',
  'Doux et rassurant',
  'Urgent et accrocheur'
];

const MUSIQUE_GENRE_OPTIONS = [
  'Afrobeats moderne',
  'Amapiano doux',
  'Gospel inspirant',
  'Coupé-Décalé festif',
  'Lo-Fi chill',
  'Acoustique guitare-voix'
];

const MUSIQUE_AMBIANCE_OPTIONS = [
  'Solaire et optimiste',
  'Énergique et motivante',
  'Douce et apaisante',
  'Élégante et luxueuse',
  'Festive et dansante'
];

const MUSIQUE_TEMPO_OPTIONS = [
  'Lent (75 BPM)',
  'Modéré (98 BPM)',
  'Dansant (116 BPM)',
  'Rapide (130 BPM)'
];

const MUSIQUE_VOIX_OPTIONS = [
  'Instrumental sans voix',
  'Chœurs chaleureux discrets',
  'Voix féminine douce',
  'Voix masculine rythmée'
];

const VIDEO_EXAMPLES: PromptExample<VideoFormState>[] = [
  {
    titre: 'Boutique mode à Lomé',
    prompt:
      'Jeune créatrice africaine souriante qui présente une robe en pagne wax moderne dans une boutique lumineuse à Lomé, lumière dorée du soleil, travelling lent vers le sujet, rendu cinématique réaliste.',
    form: {
      sujet: 'Jeune créatrice africaine souriante',
      action: 'présente une robe en pagne wax moderne',
      decor: 'une boutique lumineuse à Lomé',
      lumiere: 'Lumière dorée du soleil',
      camera: 'Travelling lent vers le sujet',
      style: 'Cinématique réaliste'
    }
  },
  {
    titre: 'Plat restaurant appétissant',
    prompt:
      'Assiette fumante de poulet braisé doré avec attiéké et alloco posée sur une table en bois chaleureuse, vapeur légère visible, gros plan progressif, éclairage cinématique contrasté, publicité produit haut de gamme.',
    form: {
      sujet: 'Assiette fumante de poulet braisé doré avec attiéké et alloco',
      action: 'vapeur légère qui s’élève lentement',
      decor: 'une table en bois chaleureuse',
      lumiere: 'Éclairage cinématique contrasté',
      camera: 'Gros plan progressif',
      style: 'Publicité produit haut de gamme'
    }
  },
  {
    titre: 'Flacon de parfum sur marbre',
    prompt:
      'Flacon de parfum en verre ambré entouré de gouttelettes d’eau sur un socle en marbre noir, reflet doré subtil, mouvement fluide autour du sujet, studio propre et lumineux, publicité produit haut de gamme.',
    form: {
      sujet: 'Flacon de parfum en verre ambré',
      action: 'entouré de gouttelettes d’eau brillantes',
      decor: 'un socle en marbre noir',
      lumiere: 'Studio propre et lumineux',
      camera: 'Mouvement fluide autour du sujet',
      style: 'Publicité produit haut de gamme'
    }
  },
  {
    titre: 'Vue aérienne côte Atlantique',
    prompt:
      'Plage bordée de cocotiers et vagues dorées de l’océan Atlantique au coucher du soleil, plan drone aérien fluide au-dessus du littoral, lumière dorée du soleil, rendu chaud et vibrant.',
    form: {
      sujet: 'Plage bordée de cocotiers et vagues dorées',
      action: 'vagues douces venant caresser le sable',
      decor: 'littoral atlantique au coucher du soleil',
      lumiere: 'Lumière dorée du soleil',
      camera: 'Plan drone aérien fluide',
      style: 'Rendu chaud et vibrant'
    }
  },
  {
    titre: 'Atelier coiffure moderne',
    prompt:
      'Coiffeuse professionnelle qui finalise des tresses soignées avec un sourire confiant dans un salon moderne décoré de plantes vertes, studio propre et lumineux, plan fixe stable, documentaire authentique.',
    form: {
      sujet: 'Coiffeuse professionnelle et sa cliente',
      action: 'finalise des tresses soignées avec un sourire confiant',
      decor: 'un salon moderne décoré de plantes vertes',
      lumiere: 'Studio propre et lumineux',
      camera: 'Plan fixe stable',
      style: 'Documentaire authentique'
    }
  },
  {
    titre: 'Livreur urbain dynamique',
    prompt:
      'Livreur à moto souriant avec un colis soigneusement emballé traversant une avenue urbaine moderne au petit matin, soleil naturel de midi, travelling lent vers le sujet, cinématique réaliste.',
    form: {
      sujet: 'Livreur à moto souriant avec un colis',
      action: 'traverse une avenue dynamique et remet un paquet',
      decor: 'rue urbaine moderne bordée d’arbres',
      lumiere: 'Soleil naturel de midi',
      camera: 'Travelling lent vers le sujet',
      style: 'Cinématique réaliste'
    }
  }
];

const AUDIO_EXAMPLES: PromptExample<AudioFormState>[] = [
  {
    titre: 'Promo restaurant week-end',
    prompt:
      'Envie d’un bon poulet braisé bien chaud avec attiéké frais ? Ce week-end seulement, profite de notre menu complet à 2 500 francs CFA avec livraison offerte à Lomé. Écris-nous sur WhatsApp pour commander maintenant !',
    form: {
      format: 'Publicité WhatsApp / TikTok',
      publicCible: 'Clients gourmands à Lomé',
      accroche: 'Envie d’un bon poulet braisé bien chaud avec attiéké frais ?',
      details: 'Menu complet à 2 500 francs CFA avec livraison offerte à Lomé ce week-end',
      appelAction: 'Écris-nous sur WhatsApp pour commander maintenant !',
      ton: 'Chaleureux et dynamique'
    }
  },
  {
    titre: 'Accueil téléphonique entreprise',
    prompt:
      'Bienvenue chez Horizon Services. Tous nos conseillers sont actuellement en ligne. Laisse-nous un message sur WhatsApp et nous te répondons en moins de quinze minutes. Merci pour ta confiance !',
    form: {
      format: 'Message d’accueil client',
      publicCible: 'Clients appelant le standard',
      accroche: 'Bienvenue chez Horizon Services.',
      details: 'Nos conseillers répondent en moins de quinze minutes sur WhatsApp',
      appelAction: 'Laisse-nous un message et merci pour ta confiance !',
      ton: 'Professionnel et posé'
    }
  },
  {
    titre: 'Annonce formation pratique',
    prompt:
      'Tu veux maîtriser la bureautique et les outils numériques en quatre semaines ? Les inscriptions pour la nouvelle session sont ouvertes, avec attestation à la fin et paiement en deux tranches. Réserve vite ta place !',
    form: {
      format: 'Annonce d’événement',
      publicCible: 'Jeunes actifs et étudiants',
      accroche: 'Tu veux maîtriser la bureautique et les outils numériques en quatre semaines ?',
      details: 'Inscriptions ouvertes, attestation incluse, paiement en deux tranches',
      appelAction: 'Réserve vite ta place !',
      ton: 'Enthousiaste et énergique'
    }
  },
  {
    titre: 'Nouvel arrivage boutique',
    prompt:
      'Les nouvelles pièces viennent tout juste d’arriver en boutique ! Sacs, tenues élégantes et accessoires choisis pour toi, payables par T-Money ou à la livraison. Regarde notre catalogue et commande avant rupture de stock.',
    form: {
      format: 'Publicité WhatsApp / TikTok',
      publicCible: 'Clientèle boutique en ligne',
      accroche: 'Les nouvelles pièces viennent tout juste d’arriver en boutique !',
      details: 'Sacs, tenues et accessoires payables par T-Money ou à la livraison',
      appelAction: 'Regarde notre catalogue et commande avant rupture de stock.',
      ton: 'Urgent et accrocheur'
    }
  },
  {
    titre: 'Présentation salon de coiffure',
    prompt:
      'Chez Maison Éclat, prends enfin du temps pour toi. Tresses fines, pose de perruques et soins capillaires dans un espace calme et climatisé. Prends rendez-vous dès aujourd’hui sans attendre.',
    form: {
      format: 'Narration vidéo promo',
      publicCible: 'Femmes cherchant un salon soigné',
      accroche: 'Chez Maison Éclat, prends enfin du temps pour toi.',
      details: 'Tresses fines, pose de perruques et soins dans un espace climatisé',
      appelAction: 'Prends rendez-vous dès aujourd’hui sans attendre.',
      ton: 'Doux et rassurant'
    }
  },
  {
    titre: 'Invitation événement / concert',
    prompt:
      'Rendez-vous ce samedi à partir de dix-neuf heures pour une soirée inoubliable ! Artistes invités, ambiance festive et surprises toute la nuit. Prends ton billet en prévente dès maintenant.',
    form: {
      format: 'Annonce d’événement',
      publicCible: 'Grand public et jeunes',
      accroche: 'Rendez-vous ce samedi à partir de dix-neuf heures pour une soirée inoubliable !',
      details: 'Artistes invités, ambiance festive et surprises toute la nuit',
      appelAction: 'Prends ton billet en prévente dès maintenant.',
      ton: 'Enthousiaste et énergique'
    }
  }
];

const MUSIQUE_EXAMPLES: PromptExample<MusiqueFormState>[] = [
  {
    titre: 'Afrobeats solaire pub boutique',
    prompt:
      'Afrobeats moderne, ambiance solaire et optimiste, tempo dansant (116 BPM), percussions douces, guitare électrique mélodique, basse ronde chaleureuse, instrumental sans voix, parfait pour une vidéo publicitaire.',
    form: {
      genre: 'Afrobeats moderne',
      ambiance: 'Solaire et optimiste',
      tempo: 'Dansant (116 BPM)',
      instruments: 'percussions douces, guitare électrique mélodique, basse ronde',
      voix: 'Instrumental sans voix',
      usage: 'vidéo publicitaire'
    }
  },
  {
    titre: 'Amapiano chill et chic',
    prompt:
      'Amapiano doux, ambiance élégante et luxueuse, tempo modéré (98 BPM), log drum profond, piano électrique feutré et shakers légers, instrumental sans voix, idéal pour un défilé ou une présentation produit.',
    form: {
      genre: 'Amapiano doux',
      ambiance: 'Élégante et luxueuse',
      tempo: 'Modéré (98 BPM)',
      instruments: 'log drum profond, piano électrique feutré, shakers légers',
      voix: 'Instrumental sans voix',
      usage: 'présentation produit'
    }
  },
  {
    titre: 'Gospel inspirant & chœurs',
    prompt:
      'Gospel inspirant, ambiance énergique et motivante, tempo modéré (98 BPM), piano acoustique, orgue chaleureux, batterie claire et chœurs chaleureux discrets, idéal pour un événement ou un message d’espoir.',
    form: {
      genre: 'Gospel inspirant',
      ambiance: 'Énergique et motivante',
      tempo: 'Modéré (98 BPM)',
      instruments: 'piano acoustique, orgue chaleureux, batterie claire',
      voix: 'Chœurs chaleureux discrets',
      usage: 'événement ou message d’espoir'
    }
  },
  {
    titre: 'Lo-Fi doux pour tutoriel',
    prompt:
      'Lo-Fi chill, ambiance douce et apaisante, tempo lent (75 BPM), piano feutré, nappes chaleureuses, rythme discret, instrumental sans voix, fond sonore discret pour formation ou vidéo explicative.',
    form: {
      genre: 'Lo-Fi chill',
      ambiance: 'Douce et apaisante',
      tempo: 'Lent (75 BPM)',
      instruments: 'piano feutré, nappes chaleureuses, rythme discret',
      voix: 'Instrumental sans voix',
      usage: 'formation ou vidéo explicative'
    }
  },
  {
    titre: 'Coupé-Décalé festif',
    prompt:
      'Coupé-Décalé festif, ambiance festive et dansante, tempo rapide (130 BPM), percussions énergiques, cuivres joyeux, guitare rythmée et basse percutante, instrumental sans voix, pour annonce d’événement ou fête.',
    form: {
      genre: 'Coupé-Décalé festif',
      ambiance: 'Festive et dansante',
      tempo: 'Rapide (130 BPM)',
      instruments: 'percussions énergiques, cuivres joyeux, guitare rythmée',
      voix: 'Instrumental sans voix',
      usage: 'annonce d’événement ou fête'
    }
  },
  {
    titre: 'Acoustique chaleureux restaurant',
    prompt:
      'Acoustique guitare-voix, ambiance solaire et optimiste, tempo modéré (98 BPM), guitare acoustique claire, djembé léger et claps doux, voix féminine douce, idéal pour présenter un restaurant ou un café.',
    form: {
      genre: 'Acoustique guitare-voix',
      ambiance: 'Solaire et optimiste',
      tempo: 'Modéré (98 BPM)',
      instruments: 'guitare acoustique claire, djembé léger, claps doux',
      voix: 'Voix féminine douce',
      usage: 'présenter un restaurant ou café'
    }
  }
];

function assembleImagePrompt(f: ImageFormState): string {
  const parts: string[] = [];
  if (f.sujet.trim()) parts.push(f.sujet.trim());
  if (f.style.trim()) parts.push(f.style.trim().toLowerCase());
  if (f.ambiance.trim()) parts.push(f.ambiance.trim().toLowerCase());
  if (f.cadrage.trim()) parts.push(f.cadrage.trim().toLowerCase());
  if (f.couleurs.trim()) parts.push(`couleurs ${f.couleurs.trim().toLowerCase()}`);
  if (f.aEviter.trim()) parts.push(`à éviter : ${f.aEviter.trim().toLowerCase()}`);
  if (parts.length === 0) return '';
  const joined = parts.join(', ');
  return joined.charAt(0).toUpperCase() + joined.slice(1) + '.';
}

function assembleVideoPrompt(f: VideoFormState): string {
  const parts: string[] = [];
  if (f.sujet.trim()) parts.push(f.sujet.trim());
  if (f.action.trim()) parts.push(f.action.trim());
  if (f.decor.trim()) parts.push(`dans ${f.decor.trim()}`);
  if (f.lumiere.trim()) parts.push(f.lumiere.trim().toLowerCase());
  if (f.camera.trim()) parts.push(f.camera.trim().toLowerCase());
  if (f.style.trim()) parts.push(`style ${f.style.trim().toLowerCase()}`);
  if (parts.length === 0) return '';
  const joined = parts.join(', ');
  return joined.charAt(0).toUpperCase() + joined.slice(1) + '.';
}

function assembleAudioPrompt(f: AudioFormState): string {
  const blocks: string[] = [];
  if (f.accroche.trim()) {
    blocks.push(f.accroche.trim());
  } else if (f.format.trim()) {
    blocks.push(
      f.publicCible.trim()
        ? `[${f.format.trim()} pour ${f.publicCible.trim()}]`
        : `[${f.format.trim()}]`
    );
  }
  if (f.details.trim()) {
    const d = f.details.trim();
    blocks.push(/[.!?]$/.test(d) ? d : `${d}.`);
  }
  if (f.appelAction.trim()) {
    const a = f.appelAction.trim();
    blocks.push(/[.!?]$/.test(a) ? a : `${a} !`);
  }
  if (blocks.length === 0 && f.ton.trim()) {
    return `(Ton ${f.ton.trim().toLowerCase()}) `;
  }
  return blocks.join(' ');
}

function assembleMusiquePrompt(f: MusiqueFormState): string {
  const parts: string[] = [];
  if (f.genre.trim()) parts.push(f.genre.trim());
  if (f.ambiance.trim()) parts.push(`ambiance ${f.ambiance.trim().toLowerCase()}`);
  if (f.tempo.trim()) parts.push(`tempo ${f.tempo.trim().toLowerCase()}`);
  if (f.instruments.trim()) parts.push(f.instruments.trim());
  if (f.voix.trim()) parts.push(f.voix.trim().toLowerCase());
  if (f.usage.trim()) parts.push(`idéal pour ${f.usage.trim()}`);
  if (parts.length === 0) return '';
  const joined = parts.join(', ');
  return joined.charAt(0).toUpperCase() + joined.slice(1) + '.';
}

export const PromptAssistantModal: React.FC<PromptAssistantModalProps> = ({
  isOpen,
  initialType,
  isVideoTypeLocked = false,
  onClose,
  onApplyPrompt
}) => {
  const [activeType, setActiveType] = useState<AssistantMediaType>(initialType);

  const [imageForm, setImageForm] = useState<ImageFormState>({
    sujet: '',
    style: '',
    ambiance: '',
    cadrage: '',
    couleurs: '',
    aEviter: ''
  });

  const [videoForm, setVideoForm] = useState<VideoFormState>({
    sujet: '',
    action: '',
    decor: '',
    lumiere: '',
    camera: '',
    style: ''
  });

  const [audioForm, setAudioForm] = useState<AudioFormState>({
    format: '',
    publicCible: '',
    accroche: '',
    details: '',
    appelAction: '',
    ton: ''
  });

  const [musiqueForm, setMusiqueForm] = useState<MusiqueFormState>({
    genre: '',
    ambiance: '',
    tempo: '',
    instruments: '',
    voix: '',
    usage: ''
  });

  const [previewText, setPreviewText] = useState('');
  const [manualOverride, setManualOverride] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveType(initialType);
      setCopied(false);
    }
  }, [isOpen, initialType]);

  // Recalculer l'aperçu guidé tant que l'utilisateur ne l'a pas édité manuellement
  useEffect(() => {
    if (manualOverride) return;
    if (activeType === 'image') {
      setPreviewText(assembleImagePrompt(imageForm));
    } else if (activeType === 'video') {
      setPreviewText(assembleVideoPrompt(videoForm));
    } else if (activeType === 'audio') {
      setPreviewText(assembleAudioPrompt(audioForm));
    } else {
      setPreviewText(assembleMusiquePrompt(musiqueForm));
    }
  }, [activeType, imageForm, videoForm, audioForm, musiqueForm, manualOverride]);

  if (!isOpen) return null;

  const filledCount = (() => {
    if (activeType === 'image') {
      return [
        imageForm.sujet,
        imageForm.style,
        imageForm.ambiance,
        imageForm.cadrage,
        imageForm.couleurs,
        imageForm.aEviter
      ].filter((v) => v.trim().length > 0).length;
    }
    if (activeType === 'video') {
      return [
        videoForm.sujet,
        videoForm.action,
        videoForm.decor,
        videoForm.lumiere,
        videoForm.camera,
        videoForm.style
      ].filter((v) => v.trim().length > 0).length;
    }
    if (activeType === 'audio') {
      return [
        audioForm.format,
        audioForm.publicCible,
        audioForm.accroche,
        audioForm.details,
        audioForm.appelAction,
        audioForm.ton
      ].filter((v) => v.trim().length > 0).length;
    }
    return [
      musiqueForm.genre,
      musiqueForm.ambiance,
      musiqueForm.tempo,
      musiqueForm.instruments,
      musiqueForm.voix,
      musiqueForm.usage
    ].filter((v) => v.trim().length > 0).length;
  })();

  const qualityLabel =
    filledCount >= 5
      ? 'Prompt très détaillé'
      : filledCount >= 3
      ? 'Bon niveau de détail'
      : 'Ajoute quelques détails pour un meilleur résultat';

  const handleCopy = async () => {
    if (!previewText.trim()) return;
    try {
      await navigator.clipboard.writeText(previewText.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleReset = () => {
    setManualOverride(false);
    if (activeType === 'image') {
      setImageForm({ sujet: '', style: '', ambiance: '', cadrage: '', couleurs: '', aEviter: '' });
    } else if (activeType === 'video') {
      setVideoForm({ sujet: '', action: '', decor: '', lumiere: '', camera: '', style: '' });
    } else if (activeType === 'audio') {
      setAudioForm({ format: '', publicCible: '', accroche: '', details: '', appelAction: '', ton: '' });
    } else {
      setMusiqueForm({ genre: '', ambiance: '', tempo: '', instruments: '', voix: '', usage: '' });
    }
    setPreviewText('');
  };

  const renderChipRow = (
    options: string[],
    current: string,
    onSelect: (val: string) => void
  ) => (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const active = current === opt;
        return (
          <button
            key={opt}
            type="button"
            onClick={() => {
              setManualOverride(false);
              onSelect(active ? '' : opt);
            }}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              active
                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                : 'bg-[var(--fond)] border-[var(--bord)] text-slate-200 hover:bg-[var(--carte-2)]'
            }`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="studio-modal-backdrop" onClick={onClose}>
      <div
        className="studio-modal-shell bg-[var(--carte)] border-[var(--bord)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="px-4 py-3 border-b border-[var(--bord)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-title text-sm sm:text-base font-bold text-white truncate">
                Assistant de prompt
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Guide pas à pas · aucun crédit utilisé
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-[var(--carte-2)] transition cursor-pointer shrink-0"
            aria-label="Fermer l'assistant"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenu défilant */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 min-w-0">
          {/* Sélecteur Image | Vidéo | Voix | Musique */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-[var(--fond)] border border-[var(--bord)]">
            {(
              [
                { id: 'image', label: 'Image', icon: ImageIcon },
                { id: 'video', label: 'Vidéo', icon: Video },
                { id: 'audio', label: 'Voix', icon: Mic },
                { id: 'musique', label: 'Musique', icon: Music }
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const selected = activeType === tab.id;
              const disabled = isVideoTypeLocked && tab.id !== 'video';
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setManualOverride(false);
                    setActiveType(tab.id);
                  }}
                  className={`min-h-[44px] px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-[var(--carte-2)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Indicateur de qualité 0/6 à 6/6 */}
          <div className="p-3 rounded-2xl bg-[var(--fond)] border border-[var(--bord)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">{qualityLabel}</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold tabular-nums ${
                  filledCount >= 5
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : filledCount >= 3
                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}
              >
                {filledCount}/6
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--carte-2)] overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  filledCount >= 5
                    ? 'bg-emerald-500'
                    : filledCount >= 3
                    ? 'bg-blue-500'
                    : 'bg-amber-500'
                }`}
                style={{ width: `${Math.round((filledCount / 6) * 100)}%` }}
              />
            </div>
          </div>

          {/* Formulaire guidé selon le type */}
          {activeType === 'image' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  1. Sujet principal
                </label>
                <input
                  type="text"
                  value={imageForm.sujet}
                  onChange={(e) => {
                    setManualOverride(false);
                    setImageForm((p) => ({ ...p, sujet: e.target.value }));
                  }}
                  placeholder="Ex. Flacon de parfum en verre ambré sur marbre"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  2. Style visuel
                </label>
                {renderChipRow(IMAGE_STYLE_OPTIONS, imageForm.style, (val) =>
                  setImageForm((p) => ({ ...p, style: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  3. Ambiance et lumière
                </label>
                {renderChipRow(IMAGE_AMBIANCE_OPTIONS, imageForm.ambiance, (val) =>
                  setImageForm((p) => ({ ...p, ambiance: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  4. Cadrage
                </label>
                {renderChipRow(IMAGE_CADRAGE_OPTIONS, imageForm.cadrage, (val) =>
                  setImageForm((p) => ({ ...p, cadrage: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  5. Couleurs dominantes
                </label>
                <input
                  type="text"
                  value={imageForm.couleurs}
                  onChange={(e) => {
                    setManualOverride(false);
                    setImageForm((p) => ({ ...p, couleurs: e.target.value }));
                  }}
                  placeholder="Ex. Bleu nuit, or et blanc épuré"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  6. Éléments à éviter (facultatif)
                </label>
                <input
                  type="text"
                  value={imageForm.aEviter}
                  onChange={(e) => {
                    setManualOverride(false);
                    setImageForm((p) => ({ ...p, aEviter: e.target.value }));
                  }}
                  placeholder="Ex. Texte flou, fond encombré, filigrane"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {activeType === 'video' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  1. Sujet ou personnage principal
                </label>
                <input
                  type="text"
                  value={videoForm.sujet}
                  onChange={(e) => {
                    setManualOverride(false);
                    setVideoForm((p) => ({ ...p, sujet: e.target.value }));
                  }}
                  placeholder="Ex. Jeune entrepreneure souriante"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  2. Action ou mouvement
                </label>
                <input
                  type="text"
                  value={videoForm.action}
                  onChange={(e) => {
                    setManualOverride(false);
                    setVideoForm((p) => ({ ...p, action: e.target.value }));
                  }}
                  placeholder="Ex. présente un coffret face caméra"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  3. Décor / lieu
                </label>
                <input
                  type="text"
                  value={videoForm.decor}
                  onChange={(e) => {
                    setManualOverride(false);
                    setVideoForm((p) => ({ ...p, decor: e.target.value }));
                  }}
                  placeholder="Ex. boutique moderne et lumineuse"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  4. Lumière / ambiance
                </label>
                {renderChipRow(VIDEO_LUMIERE_OPTIONS, videoForm.lumiere, (val) =>
                  setVideoForm((p) => ({ ...p, lumiere: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  5. Mouvement de caméra
                </label>
                {renderChipRow(VIDEO_CAMERA_OPTIONS, videoForm.camera, (val) =>
                  setVideoForm((p) => ({ ...p, camera: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  6. Style visuel
                </label>
                {renderChipRow(VIDEO_STYLE_OPTIONS, videoForm.style, (val) =>
                  setVideoForm((p) => ({ ...p, style: val }))
                )}
              </div>
            </div>
          )}

          {activeType === 'audio' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  1. Objectif du message
                </label>
                {renderChipRow(AUDIO_FORMAT_OPTIONS, audioForm.format, (val) =>
                  setAudioForm((p) => ({ ...p, format: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  2. Public visé
                </label>
                <input
                  type="text"
                  value={audioForm.publicCible}
                  onChange={(e) => {
                    setManualOverride(false);
                    setAudioForm((p) => ({ ...p, publicCible: e.target.value }));
                  }}
                  placeholder="Ex. Clients à Lomé sur WhatsApp"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  3. Phrase d’accroche
                </label>
                <input
                  type="text"
                  value={audioForm.accroche}
                  onChange={(e) => {
                    setManualOverride(false);
                    setAudioForm((p) => ({ ...p, accroche: e.target.value }));
                  }}
                  placeholder="Ex. Envie d’un bon poulet braisé livré chaud ?"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  4. Offre / informations principales
                </label>
                <input
                  type="text"
                  value={audioForm.details}
                  onChange={(e) => {
                    setManualOverride(false);
                    setAudioForm((p) => ({ ...p, details: e.target.value }));
                  }}
                  placeholder="Ex. Menu à 2 500 FCFA avec livraison gratuite ce week-end"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  5. Appel à l’action
                </label>
                <input
                  type="text"
                  value={audioForm.appelAction}
                  onChange={(e) => {
                    setManualOverride(false);
                    setAudioForm((p) => ({ ...p, appelAction: e.target.value }));
                  }}
                  placeholder="Ex. Écris-nous vite sur WhatsApp pour commander !"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  6. Ton souhaité
                </label>
                {renderChipRow(AUDIO_TON_OPTIONS, audioForm.ton, (val) =>
                  setAudioForm((p) => ({ ...p, ton: val }))
                )}
              </div>
            </div>
          )}

          {activeType === 'musique' && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  1. Genre musical
                </label>
                {renderChipRow(MUSIQUE_GENRE_OPTIONS, musiqueForm.genre, (val) =>
                  setMusiqueForm((p) => ({ ...p, genre: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  2. Ambiance / émotion
                </label>
                {renderChipRow(MUSIQUE_AMBIANCE_OPTIONS, musiqueForm.ambiance, (val) =>
                  setMusiqueForm((p) => ({ ...p, ambiance: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  3. Tempo / rythme
                </label>
                {renderChipRow(MUSIQUE_TEMPO_OPTIONS, musiqueForm.tempo, (val) =>
                  setMusiqueForm((p) => ({ ...p, tempo: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  4. Instruments clés
                </label>
                <input
                  type="text"
                  value={musiqueForm.instruments}
                  onChange={(e) => {
                    setManualOverride(false);
                    setMusiqueForm((p) => ({ ...p, instruments: e.target.value }));
                  }}
                  placeholder="Ex. percussions douces, guitare électrique, basse ronde"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  5. Voix ou instrumental
                </label>
                {renderChipRow(MUSIQUE_VOIX_OPTIONS, musiqueForm.voix, (val) =>
                  setMusiqueForm((p) => ({ ...p, voix: val }))
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  6. Usage prévu
                </label>
                <input
                  type="text"
                  value={musiqueForm.usage}
                  onChange={(e) => {
                    setManualOverride(false);
                    setMusiqueForm((p) => ({ ...p, usage: e.target.value }));
                  }}
                  placeholder="Ex. vidéo promotionnelle ou générique"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Aperçu modifiable */}
          <div className="space-y-2 pt-2 border-t border-[var(--bord)]">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-white uppercase tracking-wider">
                Aperçu du prompt (modifiable)
              </label>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[44px] px-2.5 text-xs font-semibold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={previewText}
              onChange={(e) => {
                setManualOverride(true);
                setPreviewText(e.target.value);
              }}
              placeholder="Remplis les champs au-dessus ou clique sur un exemple ci-dessous…"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[var(--fond)] border border-[var(--bord)] text-base text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
            />
          </div>

          {/* 6 exemples cliquables pour le type actif */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--bord)]">
            <p className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              6 exemples prêts à l’emploi
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(activeType === 'image'
                ? IMAGE_EXAMPLES
                : activeType === 'video'
                ? VIDEO_EXAMPLES
                : activeType === 'audio'
                ? AUDIO_EXAMPLES
                : MUSIQUE_EXAMPLES
              ).map((ex) => (
                <button
                  key={ex.titre}
                  type="button"
                  onClick={() => {
                    setManualOverride(false);
                    if (activeType === 'image') {
                      setImageForm(ex.form as ImageFormState);
                    } else if (activeType === 'video') {
                      setVideoForm(ex.form as VideoFormState);
                    } else if (activeType === 'audio') {
                      setAudioForm(ex.form as AudioFormState);
                    } else {
                      setMusiqueForm(ex.form as MusiqueFormState);
                    }
                    setPreviewText(ex.prompt);
                  }}
                  className="min-h-[44px] p-3 rounded-xl bg-[var(--fond)] hover:bg-[var(--carte-2)] border border-[var(--bord)] hover:border-blue-500/50 text-left transition cursor-pointer space-y-1"
                >
                  <p className="text-xs font-bold text-white">{ex.titre}</p>
                  <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                    {ex.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Pied de fenêtre */}
        <div
          className="px-4 py-3 border-t border-[var(--bord)] flex flex-wrap items-center justify-end gap-2 shrink-0 bg-[var(--fond-2)]"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={!previewText.trim()}
            onClick={handleCopy}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--carte-2)] hover:bg-[var(--bord-fort)] border border-[var(--bord)] text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Copié !</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>Copier</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!previewText.trim()}
            onClick={() => {
              onApplyPrompt(activeType, previewText.trim());
              onClose();
            }}
            className="flex-1 sm:flex-none min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-survol)] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
          >
            <span>Utiliser ce prompt</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
