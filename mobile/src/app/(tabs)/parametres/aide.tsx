/**
 * AROGYA mobile — Aide (FAQ support).
 * Port of src/app/aide/page.tsx.
 *
 * FEATURES:
 * - Real FAQ content from web (5 categories: Compte, Abonnement, Cercles, Wallet, Données).
 * - Collapsible accordion (NativeWind-styled, no external accordion lib — simple state toggle).
 * - Static content, no search (web has FaqSearch — simplified for mobile).
 * - Health disclaimer banner (visual placeholder, content from web).
 *
 * VISUAL: Matches existing screens (glass cards, emerald accents, rounded-2xl).
 */
import { useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronDown, Info } from "lucide-react-native";

interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

interface FaqCategory {
  id: string;
  label: string;
  entries: FaqEntry[];
}

// Real FAQ content from src/lib/faq.ts (verbatim)
const FAQ_CATEGORIES: FaqCategory[] = [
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

export default function AideScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Simple accordion state: track which entry IDs are expanded
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const toggleEntry = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="px-4 py-3 flex-row items-center border-b border-border">
        <Pressable onPress={() => router.back()} testID="aide-back">
          <Text className="text-sm text-muted">← Retour</Text>
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 16, paddingHorizontal: 16, paddingTop: 16 }}
        testID="aide-scroll"
      >
        <View className="mb-6">
          <Text className="text-3xl font-semibold text-foreground mb-1">Aide</Text>
          <Text className="text-muted text-sm">
            Réponses aux questions fréquentes. Contacte support@arogya.purama.dev si besoin.
          </Text>
        </View>

        <View className="gap-4 mb-6">
          {FAQ_CATEGORIES.map((category) => (
            <View key={category.id} testID={`aide-category-${category.id}`}>
              <Text className="text-xs uppercase tracking-wider text-muted mb-2">{category.label}</Text>
              <View className="gap-2">
                {category.entries.map((entry) => {
                  const isExpanded = expandedIds.has(entry.id);
                  return (
                    <View
                      key={entry.id}
                      testID={`aide-entry-${entry.id}`}
                      className="rounded-2xl bg-surface border border-border overflow-hidden"
                    >
                      <Pressable
                        onPress={() => toggleEntry(entry.id)}
                        className="p-4 flex-row items-center justify-between"
                        testID={`aide-toggle-${entry.id}`}
                      >
                        <Text className="text-sm font-medium text-foreground flex-1 pr-2">
                          {entry.question}
                        </Text>
                        <ChevronDown
                          color="rgba(245,245,250,0.6)"
                          size={20}
                          style={{
                            transform: [{ rotate: isExpanded ? "180deg" : "0deg" }],
                          }}
                        />
                      </Pressable>
                      {isExpanded && (
                        <View className="px-4 pb-4" testID={`aide-answer-${entry.id}`}>
                          <Text className="text-sm text-muted leading-relaxed">{entry.answer}</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>

        <View
          testID="aide-disclaimer"
          className="rounded-2xl bg-surface border border-border p-5 gap-3"
        >
          <View className="flex-row items-start gap-3">
            <Info color="#10B981" size={20} strokeWidth={1.5} />
            <View className="flex-1">
              <Text className="text-sm font-medium text-foreground mb-1">Avertissement santé</Text>
              <Text className="text-xs text-muted leading-relaxed">
                AROGYA n&apos;est pas un dispositif médical. Les conseils fournis (cercles, Oracle du sommeil) sont à
                visée éducative uniquement et ne remplacent jamais une consultation médicale. Si tu ressens des
                symptômes physiques ou psychologiques, consulte un professionnel de santé.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
