import { React } from "@vendetta/metro/common";
import { storage } from "@vendetta/plugin";
import { useProxy } from "@vendetta/storage";
import { Forms, General } from "@vendetta/ui/components";

import { refreshButtonNames } from "./buttons";
import { SeenEntry } from "./filter";

const { FormSection, FormSwitchRow, FormInput, FormRow, FormText, FormDivider } = Forms;
const { ScrollView } = General;

function Switch({ k, label, sub }: { k: string; label: string; sub?: string }) {
    return (
        <FormSwitchRow
            label={label}
            subLabel={sub}
            value={!!storage[k]}
            onValueChange={(v: boolean) => (storage[k] = v)}
        />
    );
}

const time = (t: number) => new Date(t).toLocaleTimeString();

export default () => {
    useProxy(storage);
    const seen: SeenEntry[] = storage.seen ?? [];

    return (
        <ScrollView style={{ flex: 1 }}>
            <FormSection title="Block">
                <Switch k="blockSheets" label="Promo bottom sheets" sub="Nitro offers, Quest and Shop sheets" />
                <Switch k="blockAlerts" label="Promo alerts" sub="Pop-up dialogs with a promotional name" />
                <Switch k="blockModals" label="Promo modals" sub="Full-screen announcements and upsells" />
                <Switch k="hideSettings" label="Promo rows in Settings" sub="Nitro, Shop, Orbs, Quests and similar entries. Changes apply after restarting Discord." />
                <Switch k="starveQuests" label="Hide Quests entirely" sub="Stops Discord loading Quests, so no cards, badges or prompts" />
            </FormSection>

            <FormSection title="Profile buttons">
                <Switch k="hideButtons" label="Hide buttons by name" sub="Removes buttons like Quests and Shop on your profile" />
                <FormInput
                    title="Button names to hide (comma-separated)"
                    placeholder="Quests, Shop"
                    value={storage.buttonNames}
                    onChange={(v: string) => { storage.buttonNames = v; refreshButtonNames(); }}
                />
                <Switch k="findMode" label="Find elements by name" sub="Lists any element that mentions a name above, even ones that aren't normal buttons. Turns itself off when Discord restarts." />
                <Switch k="logButtons" label="Log button taps" sub="Each button you tap shows up in Recent with its name. Turns itself off when Discord restarts." />
            </FormSection>

            <FormSection title="Feedback">
                <Switch k="notifyBlocked" label="Toast when something is blocked" />
                <Switch k="logAll" label="Log everything" sub="Toast and list every pop-up name and settings key, blocked or not. Use this to find one that slips through." />
            </FormSection>

            <FormSection title="Custom words (comma-separated)">
                <FormInput
                    title="Also block names containing"
                    placeholder="e.g. holiday, birthday"
                    value={storage.extraBlock}
                    onChange={(v: string) => (storage.extraBlock = v)}
                />
                <FormInput
                    title="Never block names containing"
                    placeholder="e.g. guildboost"
                    value={storage.extraAllow}
                    onChange={(v: string) => (storage.extraAllow = v)}
                />
            </FormSection>

            <FormSection title={`Recent (${seen.length})`}>
                {seen.length > 0 && (
                    <FormRow label="Clear list" onPress={() => (storage.seen = [])} />
                )}
                {seen.length === 0 ? (
                    <FormText style={{ padding: 16 }}>Nothing yet.</FormText>
                ) : (
                    seen.map((e, i) => (
                        <React.Fragment key={`${e.time}-${i}`}>
                            <FormRow
                                label={e.key}
                                subLabel={`${e.blocked ? "Blocked" : "Allowed"} ${e.via} at ${time(e.time)}`}
                            />
                            {i < seen.length - 1 && <FormDivider />}
                        </React.Fragment>
                    ))
                )}
            </FormSection>
        </ScrollView>
    );
};
