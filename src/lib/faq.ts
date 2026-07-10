/**
 * AROGYA — contenu FAQ réel (P4, `/aide`). Reflète les features réellement
 * construites (P2.A + P3) — jamais de promesse sur une feature pas encore
 * livrée (ex: audio/vidéo live cercles, différé cf task_plan.md P2.A).
 */

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export interface FaqCategory {
  id: string;
  label: string;
  entries: FaqEntry[];
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: "compte",
    label: "Compte & essai",
    entries: [
      {
        id: "essai-duree",
        question: "Combien de temps dure l'essai gratuit ?",
        answer:
          "14 jours, sans carte bancaire requise au départ. Ton essai démarre à l'inscription et tu peux utiliser toutes les fonctionnalités (cercles, Oracle du sommeil) pendant cette période.",
      },
      {
        id: "essai-fin",
        question: "Que se passe-t-il à la fin de mon essai si je ne m'abonne pas ?",
        answer:
          "Tu passes en mode lecture seule : tu gardes l'accès à ton historique et à tes cercles passés, mais tu ne peux plus créer ni rejoindre de nouvelle session tant que tu ne t'abonnes pas.",
      },
      {
        id: "mot-de-passe-oublie",
        question: "J'ai oublié mon mot de passe, comment le réinitialiser ?",
        answer:
          "Depuis la page de connexion, clique sur \"Mot de passe oublié ?\". Tu reçois un lien par email valable un temps limité pour choisir un nouveau mot de passe.",
      },
    ],
  },
  {
    id: "abonnement",
    label: "Abonnement & facturation",
    entries: [
      {
        id: "prix",
        question: "Combien coûte AROGYA ?",
        answer:
          "Un seul plan, deux formules : 9,99€/mois (-10% le premier mois) ou 79,99€/an (-33% vs mensuel). TVA non applicable (art. 293B du CGI). Détail sur la page Tarifs.",
      },
      {
        id: "annulation",
        question: "Comment annuler mon abonnement ?",
        answer:
          "En un clic depuis Paramètres → Abonnement. Aucun ticket support à ouvrir. Tu gardes l'accès jusqu'à la fin de la période déjà payée.",
      },
      {
        id: "retractation",
        question: "Puis-je me faire rembourser après avoir démarré mon essai ?",
        answer:
          "En démarrant ton essai, tu acceptes que la prestation numérique commence immédiatement (art. L221-28 3° du Code de la consommation) — le délai de rétractation de 14 jours ne s'applique donc pas aux prestations déjà fournies. Tu peux annuler à tout moment pour arrêter les prélèvements futurs.",
      },
      {
        id: "facture",
        question: "Où trouver mes factures ?",
        answer:
          "Depuis Paramètres → Abonnement → Gérer la facturation, qui ouvre le portail de facturation sécurisé.",
      },
    ],
  },
  {
    id: "cercles-oracle",
    label: "Cercles & Oracle du sommeil",
    entries: [
      {
        id: "cercle-quoi",
        question: "Qu'est-ce qu'un cercle d'intention ?",
        answer:
          "Une session collective où chaque participant partage à tour de rôle, selon une taille et une durée que tu choisis à la création. Un bouton \"je ne me sens pas bien\" est toujours disponible pendant la session.",
      },
      {
        id: "oracle-quoi",
        question: "L'Oracle du sommeil peut-il me diagnostiquer un trouble du sommeil ?",
        answer:
          "Non. L'Oracle du sommeil est un accompagnement pédagogique (hygiène de sommeil, respiration, rituels du soir) — il ne diagnostique jamais et ne remplace jamais un professionnel de santé. Si tes symptômes évoquent un trouble médical, il t'oriente vers une consultation.",
      },
    ],
  },
  {
    id: "wallet",
    label: "Wallet, points & parrainage",
    entries: [
      {
        id: "parrainage-montant",
        question: "Combien je gagne en parrainant un ami ?",
        answer:
          "50% du premier paiement de la personne que tu parraines, crédité sur ton wallet dès que son paiement est confirmé.",
      },
      {
        id: "retrait-delai",
        question: "Pourquoi mon solde de parrainage n'est pas retirable tout de suite ?",
        answer:
          "Chaque prime de parrainage est verrouillée 30 jours après crédit (délai de rétractation de la personne parrainée). Passé ce délai, elle devient retirable par IBAN, à partir de 5€.",
      },
      {
        id: "points-boutique",
        question: "À quoi servent les points de la boutique ?",
        answer:
          "À échanger contre des récompenses (ex : jours d'essai supplémentaires) depuis /boutique. Les points se gagnent via les missions, concours et achievements — fonctionnalités à venir prochainement.",
      },
    ],
  },
  {
    id: "donnees",
    label: "Confidentialité & données",
    entries: [
      {
        id: "export-donnees",
        question: "Puis-je récupérer toutes mes données ?",
        answer:
          "Oui, depuis Paramètres tu peux exporter l'intégralité de tes données personnelles (profil, wallet, historique) au format JSON, conformément au RGPD.",
      },
      {
        id: "suppression-compte",
        question: "Comment supprimer définitivement mon compte ?",
        answer:
          "Depuis Paramètres → Supprimer mon compte. L'action est irréversible et efface tes données conformément à notre politique de confidentialité.",
      },
    ],
  },
];

export const CHAT_SAV_WELCOME =
  "Bonjour, je suis l'assistant support d'AROGYA. Pose-moi ta question sur ton compte, ton abonnement ou l'app — si je ne peux pas t'aider, je t'oriente vers contact@arogya.purama.dev.";
