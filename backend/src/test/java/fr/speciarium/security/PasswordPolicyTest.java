package fr.speciarium.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class PasswordPolicyTest {

    @Test
    void trop_court() {
        assertNotNull(PasswordPolicy.validate("abc12", "julie"));
        assertNotNull(PasswordPolicy.validate(null, "julie"));
    }

    @Test
    void entierement_numerique() {
        assertEquals("Ce mot de passe est entièrement numérique.", PasswordPolicy.validate("12345678", "julie"));
    }

    @Test
    void contient_le_nom_d_utilisateur() {
        assertNotNull(PasswordPolicy.validate("JulieSql2026", "juliesql"));
    }

    @Test
    void mot_de_passe_valide() {
        assertNull(PasswordPolicy.validate("herisson-des-bois", "julie"));
    }
}
