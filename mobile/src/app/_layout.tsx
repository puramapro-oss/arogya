import "../global.css";
import { useEffect } from "react";
import { Slot, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Linking from "expo-linking";
import { useAuthStore } from "@/store/auth-store";
import { isSubscribeReturnLink } from "@/lib/subscribe";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const init = useAuthStore((s) => s.init);
  const isLoading = useAuthStore((s) => s.isLoading);
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = init();
    return unsubscribe;
  }, [init]);

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  // Handle subscribe return deep link: refresh auth/subscription state when
  // user completes Stripe checkout and returns to the app via Universal Link.
  useEffect(() => {
    const handleSubscribeReturn = (coldStart = false) => {
      init();
      if (coldStart) {
        setTimeout(() => router.replace("/(tabs)/parametres" as never), 500);
      } else {
        router.replace("/(tabs)/parametres" as never);
      }
    };

    const subscription = Linking.addEventListener("url", ({ url }) => {
      if (isSubscribeReturnLink(url)) handleSubscribeReturn();
    });

    Linking.getInitialURL().then((url) => {
      if (url && isSubscribeReturnLink(url)) handleSubscribeReturn(true);
    });

    return () => subscription.remove();
  }, [init, router]);

  if (isLoading) return null;

  return (
    <>
      <StatusBar style="light" />
      <Slot />
    </>
  );
}
