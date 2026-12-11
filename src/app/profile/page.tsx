"use client";

import { useState, useEffect, useCallback } from "react";
import TopBar from "@/components/TopBar";
import AppSidebar from "@/components/AppSidebar";
import Input from "@/components/ui/Input";
import CountryCodeSelect from "@/components/ui/CountryCodeSelect";
import Button, { Spinner } from "@/components/ui/Button";
import { user, type UserProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function ProfilePage() {
  const { user: authUser } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  // Form fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [cadreService, setCadreService] = useState("");
  const [designation, setDesignation] = useState("");
  const [headOffice, setHeadOffice] = useState("");
  const [branchOffice, setBranchOffice] = useState("");
  const [country, setCountry] = useState("");
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");

  const fetchProfile = useCallback(async () => {
    try {
      const res = await user.getProfile();
      const p = res.data;
      setProfile(p);
      const prof = (p.profile ?? p) as Record<string, string | undefined>;
      setFirstName(prof.first_name || "");
      setLastName(prof.last_name || "");
      setPhone(
        (p as { phone?: string; whatsapp_number?: string }).phone ||
          (p as { whatsapp_number?: string }).whatsapp_number ||
          prof.phone ||
          ""
      );
      setEmployeeId(prof.employee_id || "");
      setCadreService(prof.cadre_service || "");
      setDesignation(prof.designation_rank || "");
      setHeadOffice(prof.head_office_address || "");
      setBranchOffice(prof.branch_office_address || "");
      setCountry(prof.country || "");
      setState(prof.state || "");
      setDistrict(prof.district || "");
      setCity(prof.city || "");
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleSave = async () => {
    setError("");
    setSuccess("");
    const localDigits = phone.replace(/^\+\d+\s*/, "").replace(/\D/g, "");
    const totalDigits = phone.replace(/\D/g, "");
    if (localDigits.length > 0 && (localDigits.length < 10 || totalDigits.length > 15)) {
      setError("Please enter a valid mobile number (10 to 15 digits).");
      return;
    }
    setSaving(true);
    try {
      await user.updateProfile({
        first_name: firstName || undefined,
        last_name: lastName || undefined,
        phone: localDigits.length > 0 ? phone.trim() : "",
        employee_id: employeeId || undefined,
        cadre_service: cadreService || undefined,
        designation_rank: designation || undefined,
        head_office_address: headOffice || undefined,
        branch_office_address: branchOffice || undefined,
        country: country || undefined,
        state: state || undefined,
        district: district || undefined,
        city: city || undefined,
      });
      setSuccess("Profile updated successfully");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="h-dvh flex flex-col overflow-hidden">
        <TopBar />
        <div className="flex flex-1 min-h-0">
          <AppSidebar />
          <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 overflow-y-auto">
            <div className="max-w-[640px] mx-auto px-6 py-8">
              <div className="space-y-4">
                <div className="h-8 w-40 bg-sutra-line-2 rounded animate-pulse" />
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-11 w-full bg-sutra-line-2 rounded-lg animate-pulse" />
                ))}
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  const roleLabel = profile?.role === "judiciary"
    ? "Honourable Judiciary"
    : profile?.role === "legal_practitioner"
      ? "Legal Practitioner"
      : profile?.role === "mediator"
        ? "Mediator"
        : profile?.role || "—";

  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <AppSidebar />
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 overflow-y-auto">
          <div className="max-w-[640px] mx-auto px-4 sm:px-6 py-8 pb-21">
        <h1 className="text-[28px] font-bold tracking-tight mb-1">Profile</h1>
        <p className="text-[15px] text-sutra-ink-3 mb-8">
          Manage your personal and professional details
        </p>

        {/* Account info (read-only) */}
        <section className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6 mb-6">
          <h2 className="text-[13px] font-bold uppercase tracking-widest text-sutra-ink-3 mb-4">
            Account
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <span className="block text-[12px] font-semibold text-sutra-ink-3 mb-1">Email</span>
              <span className="block text-[15px] text-sutra-ink font-medium break-all">{profile?.email || "—"}</span>
            </div>
            <div className="min-w-0">
              <span className="block text-[12px] font-semibold text-sutra-ink-3 mb-1">Role</span>
              <span className="block text-[15px] text-sutra-ink font-medium break-words">{roleLabel}</span>
            </div>
            <div>
              <span className="block text-[12px] font-semibold text-sutra-ink-3 mb-1">Status</span>
              <span className={`inline-flex items-center gap-1.5 text-[14px] font-semibold ${
                profile?.account_status === "active" ? "text-green-700" : "text-amber-700"
              }`}>
                <span className={`w-2 h-2 rounded-full ${
                  profile?.account_status === "active" ? "bg-green-500" : "bg-amber-500"
                }`} />
                {profile?.account_status === "active" ? "Active" : profile?.account_status || "—"}
              </span>
            </div>
            <div>
              <span className="block text-[12px] font-semibold text-sutra-ink-3 mb-1">Member since</span>
              <span className="text-[15px] text-sutra-ink font-medium">
                {profile?.created_at
                  ? new Date(profile.created_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "—"}
              </span>
            </div>
          </div>
        </section>

        {/* Personal details */}
        <section className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6 mb-6">
          <h2 className="text-[13px] font-bold uppercase tracking-widest text-sutra-ink-3 mb-4">
            Personal Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="e.g. Rahul" />
            <Input label="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="e.g. Sharma" />
            <div>
              <label className="block text-[13px] font-semibold text-sutra-ink-2 mb-1.5">
                Mobile Number
              </label>
              <div className="flex gap-2">
                <CountryCodeSelect
                  value={phone.startsWith("+") ? phone.split(" ")[0] : "+91"}
                  onChange={(code) => {
                    const num = phone.replace(/^\+\d+\s*/, "");
                    setPhone(num ? `${code} ${num}` : "");
                  }}
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={15}
                  value={phone.replace(/^\+\d+\s*/, "").replace(/\D/g, "")}
                  onChange={(e) => {
                    const code = phone.startsWith("+") ? phone.split(" ")[0] : "+91";
                    const digits = e.target.value.replace(/\D/g, "");
                    setPhone(digits ? `${code} ${digits}` : "");
                  }}
                  placeholder="9876543210"
                  className="min-w-0 flex-1 h-11 rounded-lg border border-sutra-line bg-white px-3.5 text-[15px] text-sutra-ink outline-none focus:border-navy"
                />
              </div>
              {phone.trim() && !/^\d{10,15}$/.test(phone.replace(/^\+\d+\s*/, "")) && (
                <p className="mt-1 text-[12px] text-red-600">Enter 10 to 15 digits (numbers only)</p>
              )}
            </div>
          </div>
        </section>

        {/* Professional details */}
        <section className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6 mb-6">
          <h2 className="text-[13px] font-bold uppercase tracking-widest text-sutra-ink-3 mb-4">
            Professional Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={authUser?.role === "legal_practitioner" ? "Bar Enrollment / ID" : "Employee / Judicial ID"}
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              placeholder={authUser?.role === "legal_practitioner" ? "e.g. BCI/1234/2020" : "e.g. JUD-12345"}
            />
            <Input
              label={authUser?.role === "legal_practitioner" ? "Practice Area / Bar" : "Cadre / Service"}
              value={cadreService}
              onChange={(e) => setCadreService(e.target.value)}
              placeholder={authUser?.role === "legal_practitioner" ? "e.g. Civil & Commercial, High Court" : "e.g. State Judicial Service"}
            />
            <div className="col-span-1 sm:col-span-2">
              <Input
                label={authUser?.role === "legal_practitioner" ? "Designation / Role" : "Designation / Rank"}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder={authUser?.role === "legal_practitioner" ? "e.g. Advocate / Senior Counsel" : "e.g. District Judge"}
              />
            </div>
          </div>
        </section>

        {/* Address */}
        <section className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6 mb-6">
          <h2 className="text-[13px] font-bold uppercase tracking-widest text-sutra-ink-3 mb-4">
            Address
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="col-span-1 sm:col-span-2">
              <Input label="Head Office Address" value={headOffice} onChange={(e) => setHeadOffice(e.target.value)} placeholder="Full address" />
            </div>
            <div className="col-span-1 sm:col-span-2">
              <Input label="Branch Office Address" value={branchOffice} onChange={(e) => setBranchOffice(e.target.value)} placeholder="Full address" />
            </div>
            <Input label="Country" value={country} onChange={(e) => setCountry(e.target.value)} placeholder="e.g. India" />
            <Input label="State" value={state} onChange={(e) => setState(e.target.value)} placeholder="e.g. Delhi" />
            <Input label="District" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="e.g. New Delhi" />
            <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. New Delhi" />
          </div>
        </section>

        {/* Feedback */}
        {error && <p className="text-[13px] text-red-700 mb-4">{error}</p>}
        {success && <p className="text-[13px] text-green-700 mb-4">{success}</p>}

        {/* Save */}
        <div className="flex justify-end">
          <Button loading={saving} onClick={handleSave}>
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
          </div>
        </main>
      </div>
    </div>
  );
}
