package no.lotek;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The builder functions as a Java developer calls them: static methods on
 * `Lt`, with the options left out from the back, without `INSTANCE`,
 * `Companion` or a `null` per option. The test is in Java, so a change that
 * makes a call longer from Java stops the build here rather than in an app.
 */
class JavaCallTest {
    @Test
    void aBuilderFunctionWithoutOptions() {
        assertEquals("class=\"lt-button\"", Lt.button().toHtml());
    }

    @Test
    void anOptionWithAValueFromTheList() {
        assertEquals(
            "class=\"lt-button\" data-variant=\"secondary\"",
            Lt.button(ButtonVariant.SECONDARY).toHtml());
    }

    @Test
    void aValueFromOutsideIsLookedUpWithoutCompanion() {
        assertEquals(ButtonVariant.GHOST, ButtonVariant.of("ghost"));
        assertNull(ButtonVariant.of("Ghost"));
    }

    @Test
    void aHandwrittenBuilderFunctionWithOnlyTheId() {
        FieldParts field = Lt.field("codename");
        assertEquals("class=\"lt-label\" for=\"codename\"", field.getLabel().toHtml());
        assertEquals("id=\"codename\"", field.getControl().toHtml());
        assertEquals(FieldState.DEFAULT, field.getState());
    }

    @Test
    void theRequiredIdComesFirstAlsoWhenTheManifestListsItLater() {
        // The manifest lists nine options before `id` in `lt.suggestion`.
        SuggestionParts search = Lt.suggestion("breaker");
        assertEquals("breaker-list", search.getList().get("id"));
    }

    @Test
    void aCallWrittenForTheVersionBeforeMeansWhatItMeant() {
        // 0.51.0 took (titleId, warnAt, expiresAt, activityInterval), and
        // the Kotlin page says to write null for the options before the one
        // you need. A new option is not breaking, so it comes last, and this
        // call still sets expiresAt. `descriptionId` was once added second,
        // and the 600 went to warnAt without a word.
        SessionTimeoutParts session = Lt.sessionTimeout("session-title", null, 600);
        assertEquals("600", session.getHost().get("expires-at"));
        assertNull(session.getHost().get("warn-at"));
    }

    @Test
    void anEmptyIdThrowsAsInKotlin() {
        assertThrows(IllegalArgumentException.class, () -> Lt.field(""));
    }

    @Test
    void theRequiredOptionsOfTabs() {
        TabsParts tabs = Lt.tabs("claim", List.of("summary", "files"), "Parts of the claim");
        assertEquals("id=\"claim-files-tab\" href=\"#claim-files\"", tabs.getTabs().get(1).toHtml());
    }

    @Test
    void theClassOfAPartIsAField() {
        assertEquals("class=\"lt-card__title\"", Lt.card.title.toHtml());
    }

    // Lt.suggestion("breaker", true) set warning, where Lt.field("breaker", true)
    // sets help: the options came in the order TypeScript happened to create
    // them. The options the two share are in the same places, as the pages say.
    @Test
    void theSuggestionTakesTheFieldOptionsInTheSamePlaces() {
        assertEquals(
            Lt.field("breaker", true).getControl().get("aria-describedby"),
            Lt.suggestion("breaker", true).getControl().get("aria-describedby").split(" ")[0]);
        assertEquals(
            Lt.field("breaker", null, true, null, null, null, null, null, null, true).getControl().get("aria-invalid"),
            Lt.suggestion("breaker", null, true, null, null, null, null, null, null, true).getControl().get("aria-invalid"));
    }
}
