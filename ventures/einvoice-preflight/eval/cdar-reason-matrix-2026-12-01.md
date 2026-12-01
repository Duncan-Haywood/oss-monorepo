# CDAR reason codes by status, run against FNFE's rules (2026-12-01)

`node eval/cdar-reason-matrix.mjs` (NODE_PATH at slimdom + fontoxpath) takes FNFE-MPE's example
213 message (`fixtures/fr-fnfe/cdar/UC2_F202500004_02-CDV-213_Rejetee.xml`, France_RFE commit
97ba0f3) and swaps in each status that has its own reason list and each of the 51 codes in
BR-FR-CDV-CL-09's general list, then runs the official BR-FR-CDV set (`plain/cdar-fr.json`,
Schematron 1.4.0.04; this engine matched Saxon on 780 of 780 runs, eval/cdar-crosscheck-2026-11-17.md).
A pair counts as accepted when no BR-FR-CDV-CL-09 id fires. "210-B2G" adds a sender GlobalID
9999 under scheme 0238, the condition the B2G rule tests.

```
51 codes x 9 statuses = 459 runs
200	1	NON_TRANSMISE
206	13	AUTRE CMD_ERR SIRET_ERR CODE_ROUTAGE_ERR REF_CT_ABSENT REF_ERR PU_ERR REM_ERR QTE_ERR ART_ERR MODPAI_ERR QUALITE_ERR LIVR_INCOMP
207	26	AUTRE COORD_BANC_ERR TX_TVA_ERR MONTANTTOTAL_ERR CALCUL_ERR NON_CONFORME DOUBLON DEST_INC DEST_ERR TRANSAC_INC EMMET_INC CONTRAT_TERM DOUBLE_FACT CMD_ERR ADR_ERR SIRET_ERR CODE_ROUTAGE_ERR REF_CT_ABSENT REF_ERR PU_ERR REM_ERR QTE_ERR ART_ERR MODPAI_ERR QUALITE_ERR LIVR_INCOMP
208	7	JUSTIF_ABS COORD_BANC_ERR CMD_ERR SIRET_ERR CODE_ROUTAGE_ERR REF_CT_ABSENT REF_ERR
210	13	TX_TVA_ERR MONTANTTOTAL_ERR CALCUL_ERR NON_CONFORME DOUBLON DEST_ERR TRANSAC_INC EMMET_INC CONTRAT_TERM DOUBLE_FACT CMD_ERR ADR_ERR REF_CT_ABSENT
213	12	MONTANTTOTAL_ERR CALCUL_ERR DOUBLON DEST_INC ADR_ERR REJ_SEMAN REJ_UNI REJ_COH REJ_ADR REJ_CONT_B2G REJ_REF_PJ REJ_ASS_PJ
221	1	ROUTAGE_ERR
501	10	IRR_VIDE_F IRR_TYPE_F IRR_SYNTAX IRR_TAILLE_PJ IRR_NOM_PJ IRR_VID_PJ IRR_EXT_DOC IRR_TAILLE_F IRR_ANTIVIRUS IRR_NOM_F
210-B2G	20	RETRAIT_MAN_SERV ST_CT_NON_DECLAR SUPPR_COMP_AVOIR TRANSF_PMNT_REGIE AUTRE COORD_BANC_ERR TX_TVA_ERR MONTANTTOTAL_ERR CALCUL_ERR NON_CONFORME DOUBLON DEST_ERR TRANSAC_INC EMMET_INC CONTRAT_TERM DOUBLE_FACT CMD_ERR ADR_ERR REF_CT_ABSENT LIVR_INCOMP
```

## Findings

- Every list matches the codes written in its rule's test. The messages match the tests too, with one
  exception: **CONTACT_ACHTR** appears in the general list of 51 and in the B2G refusal message
  (21 codes named), but the B2G rule's test accepts only 20 codes and leaves it out. No status that
  has its own list accepts it. A B2G refusal (210) sent with CONTACT_ACHTR therefore fails
  BR-FR-CDV-CL-09_MDT-113_210B2G, even though the rule's own message names it as allowed.
- JUSTIF_ABS is accepted only with 208. NON_TRANSMISE is accepted only with 200, and ROUTAGE_ERR only with 221.
- 206 and 208 keep the naming clash noted in cdar.mjs: the lists here follow the rule ids, not the labels.

Not checked: what a real platform sends. These are FNFE's rules, not a platform's behaviour.
