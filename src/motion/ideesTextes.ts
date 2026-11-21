export type ActiviteMotionId =
  | 'restaurant'
  | 'salon'
  | 'boutique'
  | 'evenement'
  | 'eglise'
  | 'immobilier'
  | 'formation';

export interface ActiviteMotionOption {
  id: ActiviteMotionId;
  label: string;
}

export const ACTIVITES_MOTION: ActiviteMotionOption[] = [
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'salon', label: 'Salon de coiffure' },
  { id: 'boutique', label: 'Boutique en ligne' },
  { id: 'evenement', label: 'Événement' },
  { id: 'eglise', label: 'Église / association' },
  { id: 'immobilier', label: 'Immobilier' },
  { id: 'formation', label: 'Formation' }
];

export interface IdeeTextesMotion {
  titreResume: string;
  valeurs: Record<string, string>;
}

type IdeesParModele = Record<string, Record<ActiviteMotionId, IdeeTextesMotion[]>>;

export const IDEES_TEXTES_MOTION: IdeesParModele = {
  'titre-glisse': {
    restaurant: [
      {
        titreResume: 'Spécialité du jour',
        valeurs: {
          titre: 'Chez [Nom] — Grillades & Attiéké',
          sousTitre: 'Cuit au feu de bois · Livraison rapide à Lomé'
        }
      },
      {
        titreResume: 'Menu midi abordable',
        valeurs: {
          titre: 'Pause déjeuner à [Quartier]',
          sousTitre: 'Riz gras, poulet braisé et jus de bissap frais'
        }
      },
      {
        titreResume: 'Soirée week-end',
        valeurs: {
          titre: 'Vendredi & Samedi chez [Nom]',
          sousTitre: 'Poissons braisés, alloco et ambiance chaleureuse'
        }
      }
    ],
    salon: [
      {
        titreResume: 'Nouvelle beauté capillaire',
        valeurs: {
          titre: 'Institut [Nom] — Beauté & Tresses',
          sousTitre: 'Tresses fines, perruques posées avec soin à [Quartier]'
        }
      },
      {
        titreResume: 'Coupe homme & barbe',
        valeurs: {
          titre: 'Barber [Nom] — Dégradé propre',
          sousTitre: 'Ouvert 7j/7 sans rendez-vous · Confort climatisé'
        }
      },
      {
        titreResume: 'Soins & onglerie',
        valeurs: {
          titre: 'Sublime ton style chez [Nom]',
          sousTitre: 'Coiffure, manucure et soins visage sur mesure'
        }
      }
    ],
    boutique: [
      {
        titreResume: 'Nouvelle collection',
        valeurs: {
          titre: '[Nom] Boutique — Nouvel arrivage',
          sousTitre: 'Prêt-à-porter, sacs et pagnes disponibles dès maintenant'
        }
      },
      {
        titreResume: 'Commande WhatsApp simple',
        valeurs: {
          titre: 'Fais-toi livrer partout à Lomé',
          sousTitre: 'Paiement à la livraison ou par T-Money / Flooz'
        }
      },
      {
        titreResume: 'Qualité garantie',
        valeurs: {
          titre: 'Sélection premium par [Nom]',
          sousTitre: 'Articles authentiques expédiés en moins de 24 h'
        }
      }
    ],
    evenement: [
      {
        titreResume: 'Grande soirée / concert',
        valeurs: {
          titre: '[Nom de l’événement] — Édition 2026',
          sousTitre: 'Rendez-vous ce samedi à [Lieu] dès 19 h 00'
        }
      },
      {
        titreResume: 'Foire & exposition',
        valeurs: {
          titre: 'Foire des entrepreneurs de [Ville]',
          sousTitre: '3 jours de découvertes, stands et réseautage'
        }
      },
      {
        titreResume: 'Mariage / cérémonie',
        valeurs: {
          titre: 'Save the Date — [Nom & Nom]',
          sousTitre: 'Célébration festive entourés de nos proches'
        }
      }
    ],
    eglise: [
      {
        titreResume: 'Culte de dimanche',
        valeurs: {
          titre: 'Culte de louange et d’action de grâce',
          sousTitre: 'Ce dimanche à 8 h 30 à [Nom de l’église]'
        }
      },
      {
        titreResume: 'Action solidaire',
        valeurs: {
          titre: 'Association [Nom] — Main dans la main',
          sousTitre: 'Campagne de solidarité pour les écoles de [Ville]'
        }
      },
      {
        titreResume: 'Programme de prière',
        valeurs: {
          titre: 'Veillée de bénédiction à [Quartier]',
          sousTitre: 'Entrée libre · Viens avec ta famille et tes amis'
        }
      }
    ],
    immobilier: [
      {
        titreResume: 'Terrain titré disponible',
        valeurs: {
          titre: 'Terrains titrés à [Quartier]',
          sousTitre: 'Zone résidentielle calme · Visite gratuite avec [Nom]'
        }
      },
      {
        titreResume: 'Villa / appartement neuf',
        valeurs: {
          titre: 'Agence [Nom] — Appartements meublés',
          sousTitre: 'Sécurisés, climatisés et proches des axes principaux'
        }
      },
      {
        titreResume: 'Investissement sûr',
        valeurs: {
          titre: 'Deviens propriétaire dès cette année',
          sousTitre: 'Facilités de paiement et suivi notarié assuré'
        }
      }
    ],
    formation: [
      {
        titreResume: 'Nouvelle cohorte',
        valeurs: {
          titre: 'Centre [Nom] — Inscriptions ouvertes',
          sousTitre: 'Formation pratique avec attestation reconnue'
        }
      },
      {
        titreResume: 'Compétences digitales',
        valeurs: {
          titre: 'Maîtrise les outils numériques en 4 semaines',
          sousTitre: 'Cours du soir et week-end à [Ville] ou en ligne'
        }
      },
      {
        titreResume: 'Atelier métier',
        valeurs: {
          titre: 'Passe de débutant à professionnel',
          sousTitre: 'Encadrement personnalisé par des formateurs experts'
        }
      }
    ]
  },

  'machine-ecrire': {
    restaurant: [
      {
        titreResume: 'Invitation gourmande',
        valeurs: {
          texte: 'Tu as faim à Lomé ? Chez [Nom], nos plats sont préparés chaque matin avec des produits frais du marché. Commande maintenant.'
        }
      },
      {
        titreResume: 'Promesse service traiteur',
        valeurs: {
          texte: 'Mariages, réunions ou anniversaires : [Nom] Traiteur régale tous vos invités avec un service ponctuel et généreux.'
        }
      },
      {
        titreResume: 'Saveurs locales',
        valeurs: {
          texte: 'Gboma dessi, ayimolou, brochettes et jus naturels : retrouve le vrai goût de la cuisine maison chez [Nom].'
        }
      }
    ],
    salon: [
      {
        titreResume: 'Confiance & savoir-faire',
        valeurs: {
          texte: 'Prends soin de tes cheveux chez [Nom]. Des mains expertes, des produits doux et un accueil chaleureux à chaque visite.'
        }
      },
      {
        titreResume: 'Prise de rendez-vous',
        valeurs: {
          texte: 'Plus besoin d’attendre des heures au salon : réserve ton créneau chez [Nom] par WhatsApp et passe à l’heure.'
        }
      },
      {
        titreResume: 'Préparation cérémonie',
        valeurs: {
          texte: 'Un événement important approche ? Confie ta coiffure et ton maquillage à l’équipe [Nom] pour rayonner toute la journée.'
        }
      }
    ],
    boutique: [
      {
        titreResume: 'Histoire de marque',
        valeurs: {
          texte: 'Bienvenue chez [Nom]. Chaque article est choisi avec exigence pour allier élégance, durabilité et juste prix.'
        }
      },
      {
        titreResume: 'Garantie livraison',
        valeurs: {
          texte: 'Commande en 2 minutes sur WhatsApp : livraison à domicile à Lomé et expédition rapide vers Kara, Sokodé et l’international.'
        }
      },
      {
        titreResume: 'Offre fidélité',
        valeurs: {
          texte: 'Merci à nos clientes fidèles ! Cette semaine chez [Nom], profite de nos nouveautés avant rupture de stock.'
        }
      }
    ],
    evenement: [
      {
        titreResume: 'Annonce officielle',
        valeurs: {
          texte: 'Le compte à rebours est lancé : [Nom de l’événement] arrive à [Ville]. Réserve vite ta place avant que les billets ne s’épuisent.'
        }
      },
      {
        titreResume: 'Programme détaillé',
        valeurs: {
          texte: 'Au programme : artistes invités, découvertes culinaires, cadeaux surprises et une ambiance inoubliable dès 18 h.'
        }
      },
      {
        titreResume: 'Appel partenaires',
        valeurs: {
          texte: 'Entrepreneurs et marques : réservez votre stand pour exposer devant des centaines de visiteurs à [Nom de l’événement].'
        }
      }
    ],
    eglise: [
      {
        titreResume: 'Message d’accueil',
        valeurs: {
          texte: 'Que la paix soit avec toi. Ce dimanche, rejoins la famille de [Nom de l’église] pour un moment fort de foi et de partage.'
        }
      },
      {
        titreResume: 'Mission associative',
        valeurs: {
          texte: 'Avec l’association [Nom], chaque geste compte : ensemble, soutenons les jeunes et les familles de notre communauté.'
        }
      },
      {
        titreResume: 'Appel aux bénévoles',
        valeurs: {
          texte: 'Tu souhaites t’engager pour une bonne cause à [Ville] ? Rejoins nos équipes sur le terrain dès ce week-end.'
        }
      }
    ],
    immobilier: [
      {
        titreResume: 'Sécurité foncière',
        valeurs: {
          texte: 'Acheter un terrain en toute confiance : [Nom Immobilier] vérifie chaque titre foncier et t’accompagne jusqu’à la signature.'
        }
      },
      {
        titreResume: 'Location meublée',
        valeurs: {
          texte: 'De passage à Lomé pour le travail ou les vacances ? Découvre nos résidences propres, calmes et équipées Wi-Fi haut débit.'
        }
      },
      {
        titreResume: 'Gestion locative',
        valeurs: {
          texte: 'Propriétaire à l’étranger ou occupé ? Confie la gestion de tes immeubles à [Nom] pour des loyers suivis sans stress.'
        }
      }
    ],
    formation: [
      {
        titreResume: 'Investir en soi',
        valeurs: {
          texte: 'La meilleure décision de ton année commence aujourd’hui : forme-toi avec [Nom] et développe des compétences recherchées.'
        }
      },
      {
        titreResume: 'Méthode pratique',
        valeurs: {
          texte: '80 % de pratique, des projets réels et un suivi après la formation : voilà pourquoi nos apprenants réussissent.'
        }
      },
      {
        titreResume: 'Places limitées',
        valeurs: {
          texte: 'La prochaine session chez [Nom] démarre lundi prochain. Seulement 15 places disponibles pour garantir la qualité.'
        }
      }
    ]
  },

  'logo-apparait': {
    restaurant: [
      {
        titreResume: 'Signature restaurant',
        valeurs: {
          nom: 'Restaurant [Nom]',
          slogan: 'Le goût authentique, chaud et généreux'
        }
      },
      {
        titreResume: 'Fast-food / grill',
        valeurs: {
          nom: '[Nom] Grill',
          slogan: 'Préparé minute · Livré chez toi à Lomé'
        }
      },
      {
        titreResume: 'Service traiteur',
        valeurs: {
          nom: '[Nom] Traiteur',
          slogan: 'L’excellence culinaire pour vos réceptions'
        }
      }
    ],
    salon: [
      {
        titreResume: 'Maison de beauté',
        valeurs: {
          nom: 'Maison [Nom]',
          slogan: 'Coiffure, soins & élégance naturelle'
        }
      },
      {
        titreResume: 'Barber shop',
        valeurs: {
          nom: '[Nom] Barber Studio',
          slogan: 'Précision, fraîcheur et style au quotidien'
        }
      },
      {
        titreResume: 'Studio perruques & make-up',
        valeurs: {
          nom: '[Nom] Glam',
          slogan: 'Révèle ton éclat en toute confiance'
        }
      }
    ],
    boutique: [
      {
        titreResume: 'Boutique mode',
        valeurs: {
          nom: '[Nom] Store',
          slogan: 'Style urbain & pièces choisies avec goût'
        }
      },
      {
        titreResume: 'Shop WhatsApp / TikTok',
        valeurs: {
          nom: 'Chez [Nom] Shop',
          slogan: 'Qualité fiable · Paiement T-Money & Flooz'
        }
      },
      {
        titreResume: 'Cosmétiques / soins',
        valeurs: {
          nom: '[Nom] Beauté',
          slogan: 'Soins naturels adaptés à chaque peau'
        }
      }
    ],
    evenement: [
      {
        titreResume: 'Agence événementielle',
        valeurs: {
          nom: '[Nom] Events',
          slogan: 'Des moments mémorables de A à Z'
        }
      },
      {
        titreResume: 'Nom du festival',
        valeurs: {
          nom: '[Nom] Festival',
          slogan: 'Musique, culture et partage à [Ville]'
        }
      },
      {
        titreResume: 'Déco & organisation',
        valeurs: {
          nom: '[Nom] Décor',
          slogan: 'Sublimez vos mariages et cérémonies'
        }
      }
    ],
    eglise: [
      {
        titreResume: 'Communauté chrétienne',
        valeurs: {
          nom: 'Église [Nom]',
          slogan: 'Foi, espérance et amour fraternel'
        }
      },
      {
        titreResume: 'ONG / association',
        valeurs: {
          nom: 'Association [Nom]',
          slogan: 'Agir ensemble pour un avenir digne'
        }
      },
      {
        titreResume: 'Jeunesse & chorale',
        valeurs: {
          nom: 'Chorale [Nom]',
          slogan: 'Louange et unité au cœur de [Ville]'
        }
      }
    ],
    immobilier: [
      {
        titreResume: 'Agence immobilière',
        valeurs: {
          nom: '[Nom] Immobilier',
          slogan: 'Terrains titrés & résidences de confiance'
        }
      },
      {
        titreResume: 'Résidence meublée',
        valeurs: {
          nom: 'Résidence [Nom]',
          slogan: 'Votre confort au cœur de Lomé'
        }
      },
      {
        titreResume: 'BTP & construction',
        valeurs: {
          nom: '[Nom] Construction',
          slogan: 'Bâtir solide pour les générations futures'
        }
      }
    ],
    formation: [
      {
        titreResume: 'Académie / centre',
        valeurs: {
          nom: 'Académie [Nom]',
          slogan: 'Apprends un métier d’avenir dès aujourd’hui'
        }
      },
      {
        titreResume: 'Atelier numérique',
        valeurs: {
          nom: '[Nom] Digital Lab',
          slogan: 'Compétences pratiques pour réussir'
        }
      },
      {
        titreResume: 'Coaching pro',
        valeurs: {
          nom: '[Nom] Coaching',
          slogan: 'Passe au niveau supérieur dans ta carrière'
        }
      }
    ]
  },

  'promo-prix': {
    restaurant: [
      {
        titreResume: 'Poulet braisé + attiéké',
        valeurs: {
          produit: 'Poulet braisé + attiéké',
          prix: '2 500 FCFA',
          ancienPrix: '3 500 FCFA',
          mention: 'Livraison gratuite à Lomé',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Menu duo week-end',
        valeurs: {
          produit: '2 Burgers maison + frites + 2 jus',
          prix: '5 000 FCFA',
          ancienPrix: '7 000 FCFA',
          mention: 'Offre valable vendredi à dimanche chez [Nom]',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Poisson braisé complet',
        valeurs: {
          produit: 'Tilapia braisé + alloco + piment noir',
          prix: '4 000 FCFA',
          ancienPrix: '5 000 FCFA',
          mention: 'Chaud et prêt en 20 min à [Quartier]',
          whatsapp: '+228 [Numéro]'
        }
      }
    ],
    salon: [
      {
        titreResume: 'Forfait tresses / nattes',
        valeurs: {
          produit: 'Tresses soignées + soin hydratant',
          prix: '6 000 FCFA',
          ancienPrix: '9 000 FCFA',
          mention: 'Promo du mardi au jeudi chez [Nom]',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Pack coupe + barbe',
        valeurs: {
          produit: 'Coupe homme + barbe + serviette chaude',
          prix: '2 000 FCFA',
          ancienPrix: '3 000 FCFA',
          mention: 'Chez [Nom] Barber à [Quartier]',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Pose perruque + manucure',
        valeurs: {
          produit: 'Pose frontal + vernis gel offert',
          prix: '10 000 FCFA',
          ancienPrix: '14 000 FCFA',
          mention: 'Places limitées sur rendez-vous',
          whatsapp: '+228 [Numéro]'
        }
      }
    ],
    boutique: [
      {
        titreResume: 'Pack tenue complète',
        valeurs: {
          produit: 'Ensemble chemise + pantalon [Nom]',
          prix: '12 000 FCFA',
          ancienPrix: '18 000 FCFA',
          mention: 'Paiement T-Money / Flooz ou à la livraison',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Baskets / chaussures',
        valeurs: {
          produit: 'Baskets tendance (pointures 38 à 45)',
          prix: '15 000 FCFA',
          ancienPrix: '22 000 FCFA',
          mention: 'Stock limité · Livré le jour même à Lomé',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Coffret soin & parfum',
        valeurs: {
          produit: 'Coffret parfum + lait corporel',
          prix: '8 500 FCFA',
          ancienPrix: '12 000 FCFA',
          mention: 'Idée cadeau parfaite chez [Nom] Shop',
          whatsapp: '+228 [Numéro]'
        }
      }
    ],
    evenement: [
      {
        titreResume: 'Pass prévente concert',
        valeurs: {
          produit: 'Ticket Prévente — [Nom de l’événement]',
          prix: '3 000 FCFA',
          ancienPrix: '5 000 FCFA',
          mention: 'Tarif early bird jusqu’à vendredi',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Table / Pass VIP',
        valeurs: {
          produit: 'Pass VIP + boisson de bienvenue',
          prix: '10 000 FCFA',
          ancienPrix: '15 000 FCFA',
          mention: 'Réservation directe sur WhatsApp',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Stand exposant foire',
        valeurs: {
          produit: 'Stand exposant 3 jours à [Ville]',
          prix: '25 000 FCFA',
          ancienPrix: '35 000 FCFA',
          mention: 'Table + 2 chaises + visibilité incluses',
          whatsapp: '+228 [Numéro]'
        }
      }
    ],
    eglise: [
      {
        titreResume: 'Campagne don solidaire',
        valeurs: {
          produit: '1 Kit scolaire complet offert à un élève',
          prix: '5 000 FCFA',
          ancienPrix: '',
          mention: 'Action de rentrée par l’association [Nom]',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'T-shirt de l’association',
        valeurs: {
          produit: 'T-shirt officiel — Soutien [Nom]',
          prix: '4 000 FCFA',
          ancienPrix: '5 000 FCFA',
          mention: '100 % des fonds reversés à nos actions locales',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Dîner de gala solidaire',
        valeurs: {
          produit: 'Carte de soutien — Gala [Nom]',
          prix: '10 000 FCFA',
          ancienPrix: '',
          mention: 'Ce samedi à [Lieu] · Merci pour votre cœur',
          whatsapp: '+228 [Numéro]'
        }
      }
    ],
    immobilier: [
      {
        titreResume: 'Appartement meublé / nuit',
        valeurs: {
          produit: 'Studio meublé climatisé (Wi-Fi inclus)',
          prix: '20 000 FCFA',
          ancienPrix: '28 000 FCFA',
          mention: 'Tarif spécial séjour dès 3 nuits à [Quartier]',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Lot de terrain promo',
        valeurs: {
          produit: 'Demi-lot titré à [Quartier]',
          prix: '4 500 000 FCFA',
          ancienPrix: '5 500 000 FCFA',
          mention: 'Visite gratuite ce week-end avec [Nom]',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Location 2 chambres salon',
        valeurs: {
          produit: 'Appartement 2 chambres + salon neuf',
          prix: '85 000 FCFA',
          ancienPrix: '100 000 FCFA',
          mention: 'Par mois · Quartier calme et sécurisé',
          whatsapp: '+228 [Numéro]'
        }
      }
    ],
    formation: [
      {
        titreResume: 'Formation bureautique / IA',
        valeurs: {
          produit: 'Formation Word, Excel & Outils pro',
          prix: '15 000 FCFA',
          ancienPrix: '25 000 FCFA',
          mention: 'Attestation incluse · Inscription ouverte chez [Nom]',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Atelier entrepreneuriat',
        valeurs: {
          produit: 'Bootcamp Vendre sur WhatsApp & TikTok',
          prix: '10 000 FCFA',
          ancienPrix: '18 000 FCFA',
          mention: 'Tarif promo pour les 10 premiers inscrits',
          whatsapp: '+228 [Numéro]'
        }
      },
      {
        titreResume: 'Formation métier pratique',
        valeurs: {
          produit: 'Session complète [Nom du métier] (1 mois)',
          prix: '35 000 FCFA',
          ancienPrix: '50 000 FCFA',
          mention: 'Paiement possible en 2 tranches',
          whatsapp: '+228 [Numéro]'
        }
      }
    ]
  },

  'compte-rebours': {
    restaurant: [
      {
        titreResume: 'Ouverture du restaurant',
        valeurs: {
          depart: '5',
          texteFinal: '[Nom] ouvre ses portes ! -20 % aujourd’hui'
        }
      },
      {
        titreResume: 'Commande du midi',
        valeurs: {
          depart: '3',
          texteFinal: 'Ton plat chaud est prêt ! Commande maintenant'
        }
      },
      {
        titreResume: 'Fin de promo du soir',
        valeurs: {
          depart: '5',
          texteFinal: 'Menu grillades à 2 500 FCFA ce soir seulement !'
        }
      }
    ],
    salon: [
      {
        titreResume: 'Fin de promo coiffure',
        valeurs: {
          depart: '3',
          texteFinal: 'Dernières places promo chez [Nom] ! Réserve vite'
        }
      },
      {
        titreResume: 'Inauguration salon',
        valeurs: {
          depart: '5',
          texteFinal: 'Ouverture du nouveau salon [Nom] à [Quartier] !'
        }
      },
      {
        titreResume: 'Prête pour briller',
        valeurs: {
          depart: '3',
          texteFinal: 'Change de look aujourd’hui chez [Nom]'
        }
      }
    ],
    boutique: [
      {
        titreResume: 'Vente flash',
        valeurs: {
          depart: '5',
          texteFinal: 'Vente flash [Nom] : jusqu’à -40 % maintenant !'
        }
      },
      {
        titreResume: 'Nouvel arrivage',
        valeurs: {
          depart: '3',
          texteFinal: 'Nouveau stock en ligne ! Écris sur WhatsApp'
        }
      },
      {
        titreResume: 'Dernières pièces',
        valeurs: {
          depart: '3',
          texteFinal: 'Il ne reste que quelques articles chez [Nom]'
        }
      }
    ],
    evenement: [
      {
        titreResume: 'Lancement événement',
        valeurs: {
          depart: '5',
          texteFinal: 'C’est parti ! [Nom de l’événement] commence !'
        }
      },
      {
        titreResume: 'Clôture billetterie',
        valeurs: {
          depart: '3',
          texteFinal: 'Prends ton ticket avant ce soir minuit !'
        }
      },
      {
        titreResume: 'Live / directe imminent',
        valeurs: {
          depart: '5',
          texteFinal: 'Restez connectés, on démarre dans un instant !'
        }
      }
    ],
    eglise: [
      {
        titreResume: 'Début du programme',
        valeurs: {
          depart: '5',
          texteFinal: 'Bienvenue à [Nom de l’église] ! Le culte commence'
        }
      },
      {
        titreResume: 'Collecte solidaire',
        valeurs: {
          depart: '3',
          texteFinal: 'Ensemble, relevons le défi pour [Ville] !'
        }
      },
      {
        titreResume: 'Conférence / veillée',
        valeurs: {
          depart: '5',
          texteFinal: 'Ce soir à 19 h à [Lieu] : ne manque pas ça !'
        }
      }
    ],
    immobilier: [
      {
        titreResume: 'Journée portes ouvertes',
        valeurs: {
          depart: '3',
          texteFinal: 'Visite gratuite des terrains [Nom] ce samedi !'
        }
      },
      {
        titreResume: 'Offre lancement résidence',
        valeurs: {
          depart: '5',
          texteFinal: 'Réserve ton appartement neuf à [Quartier] !'
        }
      },
      {
        titreResume: 'Derniers lots disponibles',
        valeurs: {
          depart: '3',
          texteFinal: 'Plus que 4 lots titrés disponibles chez [Nom]'
        }
      }
    ],
    formation: [
      {
        titreResume: 'Clôture des inscriptions',
        valeurs: {
          depart: '3',
          texteFinal: 'Dernier jour pour t’inscrire chez [Nom] !'
        }
      },
      {
        titreResume: 'Début du webinaire',
        valeurs: {
          depart: '5',
          texteFinal: 'La masterclass gratuite démarre maintenant !'
        }
      },
      {
        titreResume: 'Rentrée nouvelle promo',
        valeurs: {
          depart: '5',
          texteFinal: 'Rentrée [Nom] ce lundi — Rejoins la cohorte !'
        }
      }
    ]
  },

  'mots-claquent': {
    restaurant: [
      {
        titreResume: 'Accroche rapide grillades',
        valeurs: {
          phrase: 'Faim à Lomé ? Commande chez [Nom], chaud et livré !'
        }
      },
      {
        titreResume: 'Cuisine fraîche chaque jour',
        valeurs: {
          phrase: 'Plats frais chaque matin. Goût maison. Prix doux.'
        }
      },
      {
        titreResume: 'Invitation week-end',
        valeurs: {
          phrase: 'Poulet braisé, attiéké, jus frais : passe chez [Nom] !'
        }
      }
    ],
    salon: [
      {
        titreResume: 'Transformation express',
        valeurs: {
          phrase: 'Nouveau look. Confiance totale. Rendez-vous chez [Nom].'
        }
      },
      {
        titreResume: 'Tresses & soin pro',
        valeurs: {
          phrase: 'Des tresses propres qui durent vraiment. Viens voir [Nom].'
        }
      },
      {
        titreResume: 'Barber propre',
        valeurs: {
          phrase: 'Dégradé net. Barbe taillée. Style garanti chez [Nom].'
        }
      }
    ],
    boutique: [
      {
        titreResume: 'Vente WhatsApp rapide',
        valeurs: {
          phrase: 'Qualité vérifiée. Prix honnête. Livré en 24 h chez [Nom].'
        }
      },
      {
        titreResume: 'Nouveau stock tendance',
        valeurs: {
          phrase: 'Nouvel arrivage arrivé ! Écris vite sur WhatsApp.'
        }
      },
      {
        titreResume: 'Confiance paiement',
        valeurs: {
          phrase: 'Commande simple. Paie par T-Money, Flooz ou à la livraison.'
        }
      }
    ],
    evenement: [
      {
        titreResume: 'Invitation choc',
        valeurs: {
          phrase: 'Ce samedi. À [Lieu]. Ne rate surtout pas [Nom] !'
        }
      },
      {
        titreResume: 'Énergie festival',
        valeurs: {
          phrase: 'Musique, découvertes, surprises : réserve ta place dès maintenant !'
        }
      },
      {
        titreResume: 'Derniers billets',
        valeurs: {
          phrase: 'Les places partent vite ! Prends ton pass aujourd’hui.'
        }
      }
    ],
    eglise: [
      {
        titreResume: 'Invitation dimanche',
        valeurs: {
          phrase: 'Un moment de paix et de foi à [Nom]. Bienvenue !'
        }
      },
      {
        titreResume: 'Solidarité active',
        valeurs: {
          phrase: 'Un petit geste change une vie. Agis avec [Nom].'
        }
      },
      {
        titreResume: 'Message d’unité',
        valeurs: {
          phrase: 'Ensemble pour bâtir, partager et soutenir notre communauté.'
        }
      }
    ],
    immobilier: [
      {
        titreResume: 'Terrain sécurisé',
        valeurs: {
          phrase: 'Titre foncier vérifié. Aucun litige. Visite gratuite avec [Nom].'
        }
      },
      {
        titreResume: 'Résidence confort',
        valeurs: {
          phrase: 'Calme, propre, climatisé : réserve ton séjour chez [Nom].'
        }
      },
      {
        titreResume: 'Investir maintenant',
        valeurs: {
          phrase: 'N’attends plus pour acheter ton terrain à [Quartier].'
        }
      }
    ],
    formation: [
      {
        titreResume: 'Appel action rapide',
        valeurs: {
          phrase: 'Apprends. Pratique. Gagne ta vie. Inscris-toi chez [Nom].'
        }
      },
      {
        titreResume: 'Compétence d’avenir',
        valeurs: {
          phrase: '4 semaines de pratique intensive. Attestation reconnue à la fin.'
        }
      },
      {
        titreResume: 'Places limitées',
        valeurs: {
          phrase: '15 places seulement ! Réserve la tienne aujourd’hui chez [Nom].'
        }
      }
    ]
  }
};
