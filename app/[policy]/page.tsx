import { notFound } from "next/navigation";
import { CmsOptionalActions, CmsOptionalHeroAsset, CmsOptionalLabel, CmsText } from "@/components/WebsiteCms";
import { cmsPages } from "@/lib/cmsModel";

import { policyDescriptions } from "@/lib/storefrontCms";

function policyPage(slug: string) {
  const path = `/${slug}`;
  if (!(Object.hasOwn(policyDescriptions, path))) notFound();
  const page = cmsPages.find((entry) => entry.path === path);
  if (!page) notFound();
  return { ...page, description: policyDescriptions[path] };
}

export async function generateMetadata({ params }: { params: Promise<{ policy: string }> }) {
  return { title: policyPage((await params).policy).title };
}

export default async function PolicyPage({ params }: { params: Promise<{ policy: string }> }) {
  const page = policyPage((await params).policy);
  return <main className="taazivo-home site-shell cms-information-page">
    <CmsOptionalLabel page={page.key} />
    <h1><CmsText page={page.key} field="heading">{page.title}</CmsText></h1>
    <p><CmsText page={page.key} field="description">{page.description}</CmsText></p>
    <CmsOptionalHeroAsset page={page.key} />
    <CmsOptionalActions page={page.key} />
    <a href={page.key === "faqs" ? "/farmers#sourcing-faq" : "/contact#contact-form"}>
      {page.key === "faqs" ? "Read the sourcing FAQs" : "Contact Taazivo"}
    </a>
  </main>;
}
