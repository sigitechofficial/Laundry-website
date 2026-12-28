"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addToast } from "@heroui/react";
import AuthLayout, { AuthFine, AuthHeading, authStyles } from "../../../../components/auth/AuthLayout";
import InputHeroUi from "../../../../components/InputHeroUi";
import { ButtonYouth70018 } from "../../../../components/Buttons";
import { applyReferralCode } from "../../../../utilities/accountApi";
import {
  clearReferralPrompt,
  clearStoredReferralCode,
  friendCodeIntro,
  normaliseReferralCode,
  readReferralPrompt,
} from "../../../../utilities/referral";

const NEXT = "/place-order";

/**
 * Optional step after a Google / Apple / Facebook sign-in that made a new account
 * (backend data.referralPrompt, utilities/referral.js afterSocialSignInPath): add a
 * friend's code, or skip. Opened without that prompt (by hand, or already done): goes on.
 */
export default function FriendCodePage() {
  const router = useRouter();
  const [prompt, setPrompt] = useState(undefined); // undefined = not read yet
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const stored = readReferralPrompt();
    let signedIn = false;
    try {
      signedIn = Boolean(localStorage.getItem("accessToken"));
    } catch {
      signedIn = false;
    }
    if (!stored || !signedIn) {
      clearReferralPrompt();
      router.replace(signedIn ? NEXT : "/sign-in");
      return;
    }
    setPrompt(stored);
  }, [router]);

  const goOn = () => {
    clearReferralPrompt();
    router.replace(NEXT);
  };

  const submit = async (e) => {
    e?.preventDefault?.();
    const typed = normaliseReferralCode(code);
    if (!typed || sending) return;
    setSending(true);
    setError("");
    try {
      const { message } = await applyReferralCode(typed);
      clearStoredReferralCode();
      addToast({ title: "Code added", description: message || "Your friend's offer is on your account.", color: "success", timeout: 7000 });
      goOn();
    } catch (err) {
      setError(err?.message || "This code couldn't be added. Check it, or skip for now.");
      setSending(false);
    }
  };

  if (!prompt) {
    return <AuthLayout><div className={authStyles.loading} aria-busy="true" /></AuthLayout>;
  }

  return (
    <AuthLayout>
      <AuthHeading title="Got a friend's code?" sub={friendCodeIntro(prompt.friendOffer)} />
      <form className={authStyles.form} onSubmit={submit} noValidate>
        <InputHeroUi
          type="text"
          label="Friend's code"
          placeholder="e.g. JDCAB12CD"
          name="friendCode"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            if (error) setError("");
          }}
          isInvalid={Boolean(error)}
          errorMessage={error}
        />
        <ButtonYouth70018 text="Apply code" onClick={submit} isDisabled={!normaliseReferralCode(code) || sending} isPending={sending} />
        <button
          type="button"
          onClick={goOn}
          disabled={sending}
          className="p-2 [border:0] bg-transparent text-[15px] font-bold text-jdc-blue cursor-pointer hover:underline disabled:opacity-50"
        >
          Skip for now
        </button>
        <AuthFine>You can also add it later in Profile → Invite friends, before your first order.</AuthFine>
      </form>
    </AuthLayout>
  );
}
