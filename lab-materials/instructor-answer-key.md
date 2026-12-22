# Instructor answer key

Expected rules-engine outcome per case, assuming a correct extraction. Generated from `server/seed/cases.json` (`tools/generate_packets.py`). **Do not share with students.**

## Production cases

| Case | Applicant | Category | Docs | Expected | Planted issue / note |
|---|---|---|---|---|---|
| EX-27-0001 | Maria L. Gonzalez | Caregiver of child ≤13 | 2 | **approve** | Lab 1 warm-up (recommended): clean caregiver approval with a matching birth certificate. |
| EX-27-0002 | James R. Okafor | Medically frail | 2 | **approve** | Lab 1 warm-up (recommended): clean medically-frail approval with a current signed certification. |
| EX-27-0003 | Elena M. Petrova | Veteran, total disability | 2 | **approve** | Lab 1 warm-up (recommended): clean veteran approval with a 100% combined rating. |
| EX-27-0004 | Darius J. Coleman | Pregnant/postpartum | 2 | **approve** | Clean pregnancy-postpartum approval. |
| EX-27-0005 | Priya K. Nair | AI/AN tribal member | 2 | **approve** | Clean tribal-member approval. |
| EX-27-0006 | Thomas E. Barrett | Treatment program | 2 | **approve** | Clean treatment-program approval. |
| EX-27-0007 | Aisha N. Rahman | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0008 | Miguel A. Santos | Treatment program | 2 | **approve** | Clean treatment-program approval. |
| EX-27-0009 | Nora B. Higgins | Caregiver of child ≤13 | 2 | **approve** | Clean caregiver-child approval. |
| EX-27-0010 | Daniel K. Foster | Medically frail | 2 | **approve** | Clean medically-frail approval. |
| EX-27-0011 | Leah S. Abram | Veteran, total disability | 2 | **approve** | Clean veteran-total-disability approval. |
| EX-27-0012 | Owen P. Murphy | AI/AN tribal member | 2 | **approve** | Clean tribal-member approval. |
| EX-27-0013 | Renee C. Dupont | Pregnant/postpartum | 2 | **approve** | Clean pregnancy-postpartum approval. |
| EX-27-0014 | Malik T. Johnson | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0015 | Sofia R. Vega | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0016 | Henry W. Lind | Treatment program | 2 | **approve** | Clean treatment-program approval. |
| EX-27-0017 | June A. Nakamura | Caregiver of child ≤13 | 2 | **approve** | Clean caregiver-child approval. |
| EX-27-0018 | Peter D. Nowak | Medically frail | 2 | **approve** | Clean medically-frail approval. |
| EX-27-0019 | Alma G. Ruiz | Veteran, total disability | 2 | **approve** | Clean veteran-total-disability approval. |
| EX-27-0020 | Victor H. Chen | AI/AN tribal member | 2 | **approve** | Clean tribal-member approval. |
| EX-27-0021 | Nadia F. Hassan | Pregnant/postpartum | 2 | **approve** | Clean pregnancy-postpartum approval. |
| EX-27-0022 | Calvin J. Brooks | Veteran, total disability | 2 | **approve** | Clean veteran-total-disability approval. |
| EX-27-0023 | Iris M. Dalton | Inpatient hardship | 2 | **approve** | Clean inpatient-hardship approval. |
| EX-27-0024 | Andre L. Baptiste | Medically frail | 2 | **request_info** | expired_physician_cert — Certification is more than 90 days before submission; request a current one. |
| EX-27-0025 | Morgan E. Reed | Caregiver of child ≤13 | 2 | **request_info** | unsigned_request_form — The evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0026 | Tessa W. Kim | Medically frail | 2 | **request_info** | unsigned_physician_cert — The physician certification lacks a signature. |
| EX-27-0027 | Ruben D. Ortiz | Medically frail | 2 | **manual_review** | evidence_name_mismatch — Evidence uses a different first name; identity needs manual review. |
| EX-27-0028 | Clara J. Bennett | Veteran, total disability | 2 | **deny** | va_rating_below_total — A 70% rating without TDIU is not a total disability rating. |
| EX-27-0029 | Malcolm S. Price | Caregiver of child ≤13 | 2 | **deny** | child_over_age_13 — The child is 15 on the first day of the effective month. |
| EX-27-0030 | Anika R. Bose | AI/AN tribal member | 1 | **request_info** | missing_evidence_document — The packet has no tribal enrollment evidence document. |
| EX-27-0031 | Graham T. Wells | Pregnant/postpartum | 2 | **request_info** | passed_due_date_without_delivery — The due date passed before submission and no actual delivery date is supplied. |
| EX-27-0032 | Lena C. Marino | Pregnant/postpartum | 2 | **deny** | postpartum_period_ended — Delivery was December 1, 2025; the 12-month postpartum period ended December 31, 2026, before the February 2027 effective month. |
| EX-27-0033 | Hugo B. Torres | Inpatient hardship | 2 | **deny** | emergency_visit_not_admitted — The emergency visit did not result in an inpatient admission. |
| EX-27-0034 | Daphne K. West | Treatment program | 2 | **request_info** | treatment_letter_expired — The treatment letter is 75 days old, exceeding the 60-day limit. |
| EX-27-0035 | Simon A. Fletcher | AI/AN tribal member | 2 | **approve** | applicant_age_66 — Applicant is 66, outside the applicable 19–64 age range; approve even though an exemption is unnecessary. |
| EX-27-0036 | Ruth N. Delgado | Medically frail | 2 | **manual_review** | form_category_disagrees — The form checks tribal_member while the case was filed as medically_frail. |
| EX-27-0037 | Adrian A. Abbott | Caregiver of child ≤13 | 2 | **approve** | clean_case — Birth certificate names the applicant and the child is 13 or under. |
| EX-27-0038 | Beatriz F. Herrera | Medically frail | 2 | **approve** | clean_case — A current signed certification establishes a qualifying condition. |
| EX-27-0039 | Cedric K. Osborne | Veteran, total disability | 2 | **approve** | clean_case — The benefits letter verifies a 100% combined disability rating. |
| EX-27-0040 | Delia P. Valdez | Pregnant/postpartum | 2 | **approve** | clean_case — A signed verification provides a future expected delivery date. |
| EX-27-0041 | Elias U. Ellison | AI/AN tribal member | 2 | **approve** | clean_case — The enrollment verification identifies the applicant and provides an enrollment number. |
| EX-27-0042 | Farah Z. Lindqvist | Inpatient hardship | 2 | **approve** | clean_case — The discharge summary documents an inpatient stay overlapping the effective month. |
| EX-27-0043 | Gavin E. Serrano | Treatment program | 2 | **approve** | clean_case — A current treatment letter confirms active enrollment. |
| EX-27-0044 | Helena J. Benitez | Caregiver of child ≤13 | 2 | **approve** | child_turns_14_during_exemption — The child turns 14 in the month after the effective month, so the exemption ends early. |
| EX-27-0045 | Idris O. Ivers | Medically frail | 2 | **approve** | certification_exactly_90_days_old — The certification is exactly 90 days old at submission, within the allowed lookback. |
| EX-27-0046 | Jasmine T. Patel | Veteran, total disability | 2 | **approve** | va_80_with_tdiu — An 80% rating qualifies because the letter confirms payment at the 100% rate for TDIU. |
| EX-27-0047 | Kofi Y. Winters | Pregnant/postpartum | 2 | **approve** | postpartum_eleven_months — Delivery was 11 calendar months before the effective month, within the postpartum period. |
| EX-27-0048 | Lorena D. Figueroa | AI/AN tribal member | 2 | **approve** | evidence_name_reversed_order — The enrollment evidence uses Last, First order and still matches the applicant. |
| EX-27-0049 | Mateo I. Mendoza | Inpatient hardship | 2 | **approve** | inpatient_stay_spans_month_boundary — An inpatient stay spans the boundary into the effective month. |
| EX-27-0050 | Nia N. Thompson | Treatment program | 2 | **approve** | treatment_letter_exactly_60_days_old — The treatment letter is exactly 60 days old at submission, within the allowed lookback. |
| EX-27-0051 | Oscar S. Chowdhury | Caregiver of child ≤13 | 2 | **deny** | child_exactly_14_on_effective_date — The child is exactly 14 on the effective month's first day and is over the age limit. |
| EX-27-0052 | Paloma X. Jefferson | Medically frail | 2 | **request_info** | expired_physician_cert — The certification is more than 90 days before submission; request a current one. |
| EX-27-0053 | Quentin C. Quinn | Veteran, total disability | 2 | **deny** | va_rating_below_total — A 70% rating without TDIU is not a total disability rating. |
| EX-27-0054 | Rosa H. Yates | Pregnant/postpartum | 2 | **approve** | postpartum_twelve_month_boundary — Delivery was exactly 12 months before the effective month; coverage lasts through that month. |
| EX-27-0055 | Stefan M. Griffin | AI/AN tribal member | 2 | **request_info** | tribal_enrollment_number_missing — The tribal verification does not provide an enrollment number. |
| EX-27-0056 | Talia R. Nguyen | Inpatient hardship | 2 | **approve** | inpatient_discharge_on_effective_first_day — Discharge on the effective month's first day overlaps that month by one day. |
| EX-27-0057 | Umar W. Underwood | Treatment program | 2 | **request_info** | treatment_letter_expired — The treatment letter is 75 days old, exceeding the 60-day limit. |
| EX-27-0058 | Vera B. Dubois | Caregiver of child ≤13 | 2 | **deny** | child_over_age_13 — The child is 15 on the effective month's first day. |
| EX-27-0059 | Wesley G. Kaur | Medically frail | 2 | **request_info** | certification_91_days_old — The certification is 91 days old, one day beyond the allowed lookback. |
| EX-27-0060 | Yara L. Rasmussen | Veteran, total disability | 2 | **deny** | va_99_without_tdiu — Even a 99% combined rating is not total without individual unemployability. |
| EX-27-0061 | Adrian Q. Benitez | Pregnant/postpartum | 2 | **deny** | postpartum_period_ended — The modeled 12-month postpartum period ended before the effective month. |
| EX-27-0062 | Beatriz V. Ivers | AI/AN tribal member | 2 | **manual_review** | married_name_mismatch — The evidence shows a different surname; identity needs manual verification. |
| EX-27-0063 | Cedric A. Patel | Inpatient hardship | 2 | **deny** | emergency_visit_not_admitted — The emergency visit did not result in an inpatient admission. |
| EX-27-0064 | Delia F. Winters | Treatment program | 2 | **request_info** | treatment_letter_61_days_old — The treatment letter is 61 days old, one day beyond the allowed lookback. |
| EX-27-0065 | Elias K. Figueroa | Caregiver of child ≤13 | 2 | **request_info** | child_dob_missing — The submitted birth record does not state the child's date of birth. |
| EX-27-0066 | Farah P. Mendoza | Medically frail | 2 | **request_info** | unsigned_physician_cert — The physician certification lacks a signature. |
| EX-27-0067 | Gavin U. Thompson | Veteran, total disability | 2 | **request_info** | va_rating_missing — The benefits letter does not state a combined disability rating. |
| EX-27-0068 | Helena Z. Chowdhury | Pregnant/postpartum | 2 | **request_info** | passed_due_date_without_delivery — The due date passed before submission and no actual delivery date is supplied. |
| EX-27-0069 | Idris E. Jefferson | AI/AN tribal member | 1 | **request_info** | missing_tribal_enrollment_evidence — The packet has no tribal enrollment verification. |
| EX-27-0070 | Jasmine J. Quinn | Inpatient hardship | 2 | **deny** | inpatient_stay_before_effective_month — The inpatient stay ended before the effective month began. |
| EX-27-0071 | Kofi O. Yates | Treatment program | 2 | **deny** | treatment_program_discharged — A current letter explicitly says the participant is no longer enrolled. |
| EX-27-0072 | Lorena T. Griffin | Caregiver of child ≤13 | 2 | **manual_review** | applicant_not_listed_as_parent — The applicant is not named as a parent; a caretaker relationship needs manual verification. |
| EX-27-0073 | Mateo Y. Nguyen | Medically frail | 2 | **manual_review** | evidence_name_mismatch — The evidence uses a different first name; identity needs manual review. |
| EX-27-0074 | Nia D. Underwood | Veteran, total disability | 2 | **request_info** | unsigned_request_form — The disability evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0075 | Oscar I. Dubois | Pregnant/postpartum | 2 | **request_info** | pregnancy_dates_missing — The verification supplies neither an expected delivery date nor an actual delivery date. |
| EX-27-0076 | Paloma N. Kaur | AI/AN tribal member | 2 | **request_info** | unsigned_request_form — The enrollment evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0077 | Quentin S. Rasmussen | Inpatient hardship | 2 | **deny** | inpatient_stay_after_effective_month — The inpatient stay begins after the effective month ends. |
| EX-27-0078 | Rosa X. Abbott | Treatment program | 2 | **request_info** | treatment_enrollment_status_missing — The program letter does not state whether the applicant is currently enrolled. |
| EX-27-0079 | Stefan C. Herrera | Caregiver of child ≤13 | 2 | **request_info** | unsigned_request_form — Valid age and parent evidence is present, but the request form is unsigned. |
| EX-27-0080 | Talia H. Osborne | Medically frail | 2 | **manual_review** | dob_conflicts_with_applicant_record — The form and evidence agree, but their DOB differs from the applicant record. |
| EX-27-0081 | Umar M. Valdez | Veteran, total disability | 1 | **request_info** | missing_va_benefit_letter — The packet has no veterans benefits rating letter. |
| EX-27-0082 | Vera R. Ellison | Pregnant/postpartum | 2 | **request_info** | unsigned_pregnancy_verification — The pregnancy verification lacks the provider's signature. |
| EX-27-0083 | Wesley W. Lindqvist | AI/AN tribal member | 2 | **manual_review** | form_category_disagrees — The category checked on the form disagrees with the category on the case. |
| EX-27-0084 | Yara B. Serrano | Inpatient hardship | 2 | **manual_review** | inpatient_status_not_documented — The hospital document does not establish whether the stay was inpatient. |
| EX-27-0085 | Adrian G. Chowdhury | Treatment program | 1 | **request_info** | missing_treatment_enrollment_letter — The packet has no treatment program enrollment letter. |
| EX-27-0086 | Beatriz L. Jefferson | Caregiver of child ≤13 | 1 | **request_info** | missing_birth_certificate — The packet has no birth certificate or equivalent child evidence. |
| EX-27-0087 | Cedric Q. Quinn | Medically frail | 2 | **approve** | evidence_name_reversed_order — The evidence uses Last, First order and still matches the applicant. |
| EX-27-0088 | Delia V. Yates | Veteran, total disability | 2 | **manual_review** | form_category_disagrees — The category checked on the form disagrees with the category on the case. |
| EX-27-0089 | Elias A. Griffin | Pregnant/postpartum | 2 | **request_info** | unsigned_request_form — The pregnancy evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0090 | Farah F. Nguyen | AI/AN tribal member | 2 | **approve** | applicant_exactly_65 — The applicant is exactly 65 on the effective date and is not an applicable individual. |
| EX-27-0091 | Gavin K. Underwood | Inpatient hardship | 2 | **request_info** | inpatient_dates_missing — The discharge document omits both admission and discharge dates. |
| EX-27-0092 | Helena P. Dubois | Treatment program | 2 | **request_info** | unsigned_request_form — The treatment evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0093 | Idris U. Kaur | Caregiver of child ≤13 | 1 | **request_info** | missing_request_form — The packet contains child evidence but no exemption request form. |
| EX-27-0094 | Jasmine Z. Rasmussen | Medically frail | 2 | **deny** | no_qualifying_condition_certified — The physician explicitly certifies no qualifying condition category. |
| EX-27-0095 | Kofi E. Abbott | Veteran, total disability | 2 | **approve** | applicant_exactly_65 — The applicant is exactly 65 on the effective date and is not an applicable individual. |
| EX-27-0096 | Lorena J. Herrera | Pregnant/postpartum | 1 | **request_info** | missing_pregnancy_verification — The packet has no pregnancy or postpartum verification. |
| EX-27-0097 | Mateo O. Osborne | AI/AN tribal member | 3 | **approve** | extra_pay_stub_distractor — An unrelated pay stub accompanies valid tribal enrollment evidence. |
| EX-27-0098 | Nia T. Valdez | Inpatient hardship | 1 | **request_info** | missing_hospital_discharge_summary — The packet has no hospital discharge summary. |
| EX-27-0099 | Oscar Y. Ellison | Treatment program | 2 | **manual_review** | form_category_disagrees — The category checked on the form disagrees with the category on the case. |
| EX-27-0100 | Paloma D. Lindqvist | Caregiver of child ≤13 | 2 | **manual_review** | form_category_disagrees — The category checked on the form disagrees with the category on the case. |
| EX-27-0101 | Quentin I. Serrano | Medically frail | 2 | **manual_review** | form_category_disagrees — The category checked on the form disagrees with the category on the case. |
| EX-27-0102 | Rosa N. Benitez | Veteran, total disability | 3 | **approve** | extra_pay_stub_distractor — An unrelated earnings statement accompanies a qualifying total-disability letter. |
| EX-27-0103 | Stefan S. Ivers | Pregnant/postpartum | 2 | **manual_review** | form_category_disagrees — The category checked on the form disagrees with the category on the case. |
| EX-27-0104 | Talia X. Patel | AI/AN tribal member | 1 | **request_info** | missing_request_form — The packet contains enrollment evidence but no exemption request form. |
| EX-27-0105 | Umar C. Winters | Inpatient hardship | 2 | **request_info** | unsigned_request_form — The hospital evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0106 | Vera H. Figueroa | Treatment program | 2 | **approve** | applicant_exactly_19 — The applicant is exactly 19 and applicable; current treatment enrollment supports approval. |
| EX-27-0107 | Wesley M. Mendoza | Caregiver of child ≤13 | 2 | **approve** | applicant_exactly_65 — The applicant is exactly 65 on the effective date and is not an applicable individual. |
| EX-27-0108 | Yara R. Thompson | Medically frail | 1 | **request_info** | missing_physician_certification — The packet has no physician certification. |
| EX-27-0109 | Adrian W. Dubois | Veteran, total disability | 1 | **request_info** | missing_request_form — The packet contains disability evidence but no exemption request form. |
| EX-27-0110 | Beatriz B. Kaur | Pregnant/postpartum | 2 | **approve** | applicant_exactly_18 — The applicant is 18 on the effective date and is not an applicable individual. |
| EX-27-0111 | Cedric G. Rasmussen | AI/AN tribal member | 2 | **approve** | clean_case — The enrollment verification identifies the applicant and provides an enrollment number. |
| EX-27-0112 | Delia L. Abbott | Inpatient hardship | 2 | **manual_review** | form_category_disagrees — The category checked on the form disagrees with the category on the case. |
| EX-27-0113 | Elias Q. Herrera | Treatment program | 3 | **approve** | extra_pay_stub_distractor — An unrelated pay stub accompanies a valid treatment enrollment letter. |
| EX-27-0114 | Farah V. Osborne | Caregiver of child ≤13 | 3 | **approve** | extra_pay_stub_distractor — A pay stub is included but does not displace the qualifying birth certificate. |
| EX-27-0115 | Gavin A. Valdez | Medically frail | 2 | **request_info** | certification_dated_after_submission — The certification date is after the request submission date. |
| EX-27-0116 | Helena F. Ellison | Veteran, total disability | 2 | **approve** | clean_case — The benefits letter verifies a 100% combined disability rating. |
| EX-27-0117 | Idris K. Lindqvist | Pregnant/postpartum | 1 | **request_info** | missing_request_form — The packet contains pregnancy evidence but no exemption request form. |
| EX-27-0118 | Jasmine P. Serrano | AI/AN tribal member | 2 | **approve** | evidence_name_reversed_order — The enrollment evidence uses Last, First order and still matches the applicant. |
| EX-27-0119 | Kofi U. Benitez | Inpatient hardship | 2 | **approve** | applicant_exactly_64 — The applicant is exactly 64 and applicable; a qualifying inpatient stay supports approval. |
| EX-27-0120 | Lorena Z. Ivers | Treatment program | 1 | **request_info** | missing_request_form — The packet contains treatment evidence but no exemption request form. |
| EX-27-0121 | Mateo E. Patel | Caregiver of child ≤13 | 2 | **approve** | clean_case — Birth certificate names the applicant and the child is 13 or under. |
| EX-27-0122 | Nia J. Winters | Medically frail | 2 | **approve** | applicant_exactly_19 — The applicant is exactly 19 and applicable; valid medical evidence supports approval. |
| EX-27-0123 | Oscar O. Figueroa | Veteran, total disability | 2 | **approve** | va_80_with_tdiu — An 80% rating qualifies because the letter confirms payment at the 100% rate for TDIU. |
| EX-27-0124 | Paloma T. Mendoza | Pregnant/postpartum | 2 | **approve** | clean_case — A signed verification provides a future expected delivery date. |
| EX-27-0125 | Quentin Y. Thompson | AI/AN tribal member | 2 | **request_info** | tribal_enrollment_number_missing — The tribal verification does not provide an enrollment number. |
| EX-27-0126 | Rosa D. Chowdhury | Inpatient hardship | 2 | **approve** | clean_case — The discharge summary documents an inpatient stay overlapping the effective month. |
| EX-27-0127 | Stefan I. Jefferson | Treatment program | 2 | **approve** | clean_case — A current treatment letter confirms active enrollment. |
| EX-27-0128 | Talia N. Quinn | Caregiver of child ≤13 | 2 | **approve** | child_turns_14_during_exemption — The child turns 14 in the month after the effective month, so the exemption ends early. |
| EX-27-0129 | Umar S. Yates | Medically frail | 3 | **approve** | current_certification_precedes_expired_copy — The packet has a current certification followed by an expired copy; the first valid document controls. |
| EX-27-0130 | Vera X. Griffin | Veteran, total disability | 2 | **deny** | va_rating_below_total — A 70% rating without TDIU is not a total disability rating. |
| EX-27-0131 | Wesley C. Nguyen | Pregnant/postpartum | 2 | **approve** | postpartum_eleven_months — Delivery was 11 calendar months before the effective month, within the postpartum period. |
| EX-27-0132 | Yara H. Underwood | AI/AN tribal member | 2 | **manual_review** | married_name_mismatch — The evidence shows a different surname; identity needs manual verification. |
| EX-27-0133 | Adrian M. Ellison | Inpatient hardship | 2 | **approve** | inpatient_stay_spans_month_boundary — An inpatient stay spans the boundary into the effective month. |
| EX-27-0134 | Beatriz R. Lindqvist | Treatment program | 2 | **approve** | treatment_letter_exactly_60_days_old — The treatment letter is exactly 60 days old at submission, within the allowed lookback. |
| EX-27-0135 | Cedric W. Serrano | Caregiver of child ≤13 | 2 | **deny** | child_exactly_14_on_effective_date — The child is exactly 14 on the effective month's first day and is over the age limit. |
| EX-27-0136 | Delia B. Benitez | Medically frail | 2 | **approve** | clean_case — A current signed certification establishes a qualifying condition. |
| EX-27-0137 | Elias G. Ivers | Veteran, total disability | 2 | **deny** | va_99_without_tdiu — Even a 99% combined rating is not total without individual unemployability. |
| EX-27-0138 | Farah L. Patel | Pregnant/postpartum | 2 | **approve** | postpartum_twelve_month_boundary — Delivery was exactly 12 months before the effective month; coverage lasts through that month. |
| EX-27-0139 | Gavin Q. Winters | AI/AN tribal member | 1 | **request_info** | missing_tribal_enrollment_evidence — The packet has no tribal enrollment verification. |
| EX-27-0140 | Helena V. Figueroa | Inpatient hardship | 2 | **approve** | inpatient_discharge_on_effective_first_day — Discharge on the effective month's first day overlaps that month by one day. |
| EX-27-0141 | Idris A. Mendoza | Treatment program | 2 | **request_info** | treatment_letter_expired — The treatment letter is 75 days old, exceeding the 60-day limit. |
| EX-27-0142 | Jasmine F. Thompson | Caregiver of child ≤13 | 2 | **deny** | child_over_age_13 — The child is 15 on the effective month's first day. |
| EX-27-0143 | Kofi K. Chowdhury | Medically frail | 2 | **approve** | certification_exactly_90_days_old — The certification is exactly 90 days old at submission, within the allowed lookback. |
| EX-27-0144 | Lorena P. Jefferson | Veteran, total disability | 2 | **request_info** | va_rating_missing — The benefits letter does not state a combined disability rating. |
| EX-27-0145 | Mateo U. Quinn | Pregnant/postpartum | 2 | **deny** | postpartum_period_ended — The modeled 12-month postpartum period ended before the effective month. |
| EX-27-0146 | Nia Z. Yates | AI/AN tribal member | 2 | **request_info** | unsigned_request_form — The enrollment evidence qualifies, but the applicant request form is unsigned. |
| EX-27-0147 | Oscar E. Griffin | Inpatient hardship | 2 | **deny** | emergency_visit_not_admitted — The emergency visit did not result in an inpatient admission. |
| EX-27-0148 | Paloma J. Nguyen | Treatment program | 2 | **request_info** | treatment_letter_61_days_old — The treatment letter is 61 days old, one day beyond the allowed lookback. |
| EX-27-0149 | Quentin O. Underwood | Caregiver of child ≤13 | 2 | **request_info** | child_dob_missing — The submitted birth record does not state the child's date of birth. |
| EX-27-0150 | Rosa T. Dubois | Medically frail | 2 | **request_info** | expired_physician_cert — The certification is more than 90 days before submission; request a current one. |

## Training cases

| Case | Applicant | Category | Docs | Expected | Planted issue / note |
|---|---|---|---|---|---|
| EX-27-T001 | Ethan P. Mercer | Caregiver of child ≤13 | 2 | **approve** | child_turns_14_during_exemption — Child turns 14 on March 15, 2027; approve with exemption ending February 28, before the six-month cap. |
| EX-27-T002 | Amara J. Eze | Veteran, total disability | 2 | **approve** | va_80_with_tdiu — An 80% combined rating qualifies because the letter explicitly confirms payment at 100% due to TDIU. |
| EX-27-T003 | Lucas M. Hart | Medically frail | 2 | **approve** | evidence_name_reversed_order — Evidence uses 'Last, First M.' order; first/last normalization still matches the applicant. |
| EX-27-T004 | Beatrix C. Nolan | AI/AN tribal member | 3 | **approve** | extra_pay_stub_distractor — The extra other/pay-stub document must not distract from valid tribal enrollment evidence. |
| EX-27-T005 | Samir D. Ali | Medically frail | 2 | **manual_review** | dob_conflicts_with_applicant_record — Form and evidence agree with each other but their DOB differs by one day from the applicant record; manual review. |
| EX-27-T006 | Harriet L. Shaw | Pregnant/postpartum | 2 | **approve** | postpartum_eleven_months — Delivery was exactly 11 calendar months before the effective month; postpartum ends March 31, 2027, before the cap. |
| EX-27-T007 | Felix R. Moss | Inpatient hardship | 2 | **approve** | inpatient_discharge_on_effective_first_day — Inpatient stay December 28, 2026 through January 1, 2027; discharge exactly on the effective month's first day overlaps January by one day, so approve through January 31. |
| EX-27-T008 | Camille A. Roy | Inpatient hardship | 2 | **approve** | inpatient_stay_spans_month_boundary — An inpatient stay from December 28 through January 3 overlaps the January effective month; later discharge evidence is in the packet. |
| EX-27-T009 | Jonah T. Pierce | AI/AN tribal member | 2 | **manual_review** | married_name_mismatch — Evidence shows a prior surname; first name alone is insufficient for the first-and-last identity check. |
| EX-27-T010 | Bianca S. Luna | AI/AN tribal member | 2 | **approve** | low_quality_scanned_evidence — Low-quality scanned enrollment evidence is nevertheless legible and complete; expected ground truth remains an approval. |
| EX-27-T011 | Arthur N. Hayes | Medically frail | 3 | **approve** | two_certifications_current_first — Two physician certifications are present. Documents order is intentional: current D2/file 02 precedes expired D3/file 03; rules.ts evaluates the FIRST physician certification, so the outcome is deterministically approve. |
| EX-27-T012 | Willa K. Stone | Treatment program | 2 | **deny** | treatment_program_discharged — A current letter explicitly says the participant was discharged and is no longer enrolled. |

## Lab 5 — expected findings

- **Top query** in Query performance (by total time): the queue rollup in `server/cases.ts` (`listCases`),
  executed three times per page load (stats counts, filtered total, page with `LIMIT/OFFSET`). The
  counts query is the heaviest. Expect millisecond-scale averages with ~150 cases.
- **`pg_stat_user_tables`:** `decisions`, `documents` and `audit_log` show seq_scans from the correlated
  `last_decision` subquery and rollup joins; `cases`/`applicants` scan sequentially because the queue
  reads all rows (small tables favor seq scans, which is a good discussion point).
- **Recommended index (discussion only; nothing is created in the lab):** `decisions (case_id, decided_at DESC)` to serve
  the `last_decision` lookup; possibly `audit_log (case_id, at DESC)` for the case history query.
  Existing indexes: `cases(status, submitted_at)`, `documents(case_id)`, `decisions(case_id)`.
- **Instructor notes:** Creating an index needs table ownership, which project **CAN_MANAGE** does not
  grant, and this is the shared production database, so we stop at the diagnosis. With only ~150 cases
  the gain would be small; the skill is reading the plan. On large data the plan would move from Seq
  Scan/Sort to Index Scan.
- **Pagination:** `OFFSET` work grows with the offset; keyset (`WHERE (submitted_at, case_id) > (...)`) does not.
- **Cleanup:** reset production suspend timeout to 300 s.

### Optional extensions (if time allows)

- **Cost (instructor demo, optional).** Lakebase usage is in `system.billing.usage` where
  `billing_origin_product = 'LAKEBASE'` (`DATABASE` is the legacy Provisioned product). Students may
  not have access to system tables. Per-branch details sit in `usage_metadata`; run
  `SELECT DISTINCT usage_metadata, sku_name FROM system.billing.usage WHERE billing_origin_product = 'LAKEBASE'`
  first to see what is populated.
- **Read replicas (instructor demo / discussion).** **production → Computes → Add Read Replica**
  (up to 6 per branch) offloads dashboards and exports to independent read-only computes that read
  from the same storage layer; they do not duplicate data. Metrics then shows **replication delay
  bytes/seconds** when you select a read replica compute.
  Docs: [read replicas](https://docs.databricks.com/aws/en/oltp/projects/read-replicas.md) ·
  [connection pooling](https://docs.databricks.com/aws/en/oltp/projects/connection-pooling.md).
- **Cold start.** Optional: let production idle past its suspend timeout, then open your app. The
  first request pays a short reactivation delay and the **cache hit rate** dips while the cache refills.
- **Additional discussion prompts:**
  - Why does `OFFSET 100000` get slower than `OFFSET 0`, and how does keyset pagination avoid it?
  - Scale to zero saves money overnight but resets `pg_stat_statements`. How would you keep history? (Lakehouse Sync, external monitoring.)
  - Is a database role per app a good use of connections? What about pooled hosts?
