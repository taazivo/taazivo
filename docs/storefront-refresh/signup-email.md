# Taazivo signup email ka setup

Supabase ka default sender poore project ke liye 2 emails per hour tak limited hai. Signup, resend aur password reset ek hi quota use karte hain. Default sender se public customers ko email bhejne par bhi restrictions hain. [Supabase SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp) aur [Auth limits](https://supabase.com/docs/guides/auth/rate-limits) dekhein.

## 1. Apna sender domain verify karein

- Jis domain ka DNS aap manage karte hain, usi ko use karein. Misal ke liye agar aapka domain `example.in` hai, to email ke liye `auth.example.in` rakh sakte hain. Website Vercel par hi reh sakti hai.
- [Resend Domains](https://resend.com/domains) mein **Add Domain** chunein. Resend jo DNS records dikhaye, unke type, name, value aur priority ko apne DNS provider mein exactly add karein. Existing website aur mailbox records ko replace na karein.
- Resend mein **Verify** karein. Domain par **Verified** dikhne ka wait karein. [Domain verification guide](https://resend.com/docs/dashboard/domains/introduction)

## 2. Supabase ko email bhejne ki access dein

[Resend API Keys](https://resend.com/api-keys) par sirf sending permission wali key banayein aur use verified domain tak limit karein. Is key ko chat, screenshot, frontend code ya GitHub mein share na karein.

Supabase mein Taazivo project kholein. **Authentication → Emails → SMTP Settings** mein custom SMTP enable karein. [Official Resend setup](https://resend.com/docs/send-with-supabase-smtp)

| Setting | Value |
| --- | --- |
| Sender name | Taazivo |
| Sender email | Verified domain par apna address, jaise `orders@auth.example.in` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | Resend ki sending key yahin paste karein |

Save ke baad **Authentication → Rate Limits** mein email limit aur provider ka sending quota check karein. Email confirmation enabled rakhein.

## 3. Signup test karein

**Authentication → URL Configuration** mein storefront URL aur allowed callback check karein. Agar storefront `https://taazivo.vercel.app` hai, signup callback `https://taazivo.vercel.app/auth/callback` hoga. Recovery ke liye isi callback par `?flow=recovery` use hota hai. [Supabase redirect guide](https://supabase.com/docs/guides/auth/redirect-urls)

Apne test email se ek baar signup karein. Usi browser mein confirmation link kholein aur account access check karein. Email na aaye to spam, Resend delivery logs aur Supabase Auth logs check karein. Password reset bhi test karein. Kisi customer ka email testing ke liye use na karein.
