import type { ComponentType } from "react";
import type { Route, SiteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import PricingPage from "./PricingPage";
import ContactPage from "./ContactPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";
import CookiesPage from "./CookiesPage";
import RefundPage from "./RefundPage";
import AboutPage from "./AboutPage";
import AutocuePage from "./AutocuePage";
import VideoTeleprompterPage from "./VideoTeleprompterPage";

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/pricing/": PricingPage,
  "/contact/": ContactPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/cookies/": CookiesPage,
  "/refund/": RefundPage,
  "/about/": AboutPage,
  "/autocue-online/": AutocuePage,
  "/video-teleprompter/": VideoTeleprompterPage,
};
