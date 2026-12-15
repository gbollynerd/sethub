-- 0085: More schools in the directory (65 new).
--
-- Well-known secondary schools, universities and polytechnics, so more people
-- find their school in "Find your school" without having to recommend it.
-- Names, short names, towns and states only: no logos (schools' crests are
-- added by SetHub admins or set owners). Existing schools are left as they
-- are; a name already in the directory is skipped by its slug.
--
-- Tertiary schools get the same starter faculties and departments as the
-- first seed (0017). Secondary schools get no houses: each set adds its own,
-- since houses differ from school to school.

insert into public.institutions (name, slug, short_name, type, city, state, ownership,
                                 has_houses, has_hostels, has_faculties, has_departments, has_prefects)
values
  ('Federal Government College, Odogbolu','federal-government-college-odogbolu','FGC Odogbolu','secondary_school','Odogbolu','Ogun','federal',true,true,false,false,true),
  ('Federal Government College, Warri','federal-government-college-warri','FGC Warri','secondary_school','Warri','Delta','federal',true,true,false,false,true),
  ('Federal Government College, Ilorin','federal-government-college-ilorin','FGC Ilorin','secondary_school','Ilorin','Kwara','federal',true,true,false,false,true),
  ('Federal Government College, Ogbomoso','federal-government-college-ogbomoso','FGC Ogbomoso','secondary_school','Ogbomoso','Oyo','federal',true,true,false,false,true),
  ('Federal Government College, Port Harcourt','federal-government-college-port-harcourt','FGC Port Harcourt','secondary_school','Port Harcourt','Rivers','federal',true,true,false,false,true),
  ('Federal Government Girls College, Benin City','federal-government-girls-college-benin-city','FGGC Benin','secondary_school','Benin City','Edo','federal',true,true,false,false,true),
  ('Federal Government Girls College, Owerri','federal-government-girls-college-owerri','FGGC Owerri','secondary_school','Owerri','Imo','federal',true,true,false,false,true),
  ('Barewa College','barewa-college','Barewa','secondary_school','Zaria','Kaduna','state',true,true,false,false,true),
  ('Government College, Umuahia','government-college-umuahia','GCU','secondary_school','Umuahia','Abia','state',true,true,false,false,true),
  ('Methodist Boys'' High School, Lagos','methodist-boys-high-school-lagos','MBHS Lagos','secondary_school','Lagos Island','Lagos','mission',true,false,false,false,true),
  ('CMS Grammar School, Lagos','cms-grammar-school-lagos','CMS Grammar','secondary_school','Bariga','Lagos','mission',true,false,false,false,true),
  ('Saint Finbarr''s College, Akoka','saint-finbarr-s-college-akoka','SFC','secondary_school','Akoka','Lagos','mission',true,false,false,false,true),
  ('Holy Child College, Ikoyi','holy-child-college-ikoyi','HCC','secondary_school','Ikoyi','Lagos','mission',true,false,false,false,true),
  ('Baptist Academy, Lagos','baptist-academy-lagos','Baptist Academy','secondary_school','Obanikoro','Lagos','mission',true,false,false,false,true),
  ('Nigerian Navy Secondary School, Ojo','nigerian-navy-secondary-school-ojo','NNSS Ojo','secondary_school','Ojo','Lagos','federal',true,true,false,false,true),
  ('International School, University of Lagos','international-school-university-of-lagos','ISL','secondary_school','Akoka','Lagos','federal',true,false,false,false,true),
  ('Baptist Boys'' High School, Abeokuta','baptist-boys-high-school-abeokuta','BBHS','secondary_school','Abeokuta','Ogun','mission',true,true,false,false,true),
  ('Abeokuta Grammar School','abeokuta-grammar-school','AGS','secondary_school','Abeokuta','Ogun','mission',true,false,false,false,true),
  ('Ijebu-Ode Grammar School','ijebu-ode-grammar-school','IOGS','secondary_school','Ijebu-Ode','Ogun','mission',true,false,false,false,true),
  ('Corona Secondary School, Agbara','corona-secondary-school-agbara','Corona Agbara','secondary_school','Agbara','Ogun','private',true,true,false,false,true),
  ('Ibadan Grammar School','ibadan-grammar-school','IGS','secondary_school','Ibadan','Oyo','mission',true,false,false,false,true),
  ('Loyola College, Ibadan','loyola-college-ibadan','Loyola Ibadan','secondary_school','Ibadan','Oyo','mission',true,false,false,false,true),
  ('Immanuel College, Ibadan','immanuel-college-ibadan','ICHS','secondary_school','Ibadan','Oyo','mission',true,false,false,false,true),
  ('Queen''s School, Ibadan','queen-s-school-ibadan','Queen''s School','secondary_school','Ibadan','Oyo','federal',true,true,false,false,true),
  ('St. Anne''s School, Ibadan','st-anne-s-school-ibadan','St. Anne''s','secondary_school','Ibadan','Oyo','mission',true,true,false,false,true),
  ('International School, University of Ibadan','international-school-university-of-ibadan','ISI','secondary_school','Ibadan','Oyo','federal',true,false,false,false,true),
  ('Christ''s School, Ado-Ekiti','christ-s-school-ado-ekiti','CSA','secondary_school','Ado-Ekiti','Ekiti','mission',true,true,false,false,true),
  ('Olashore International School','olashore-international-school','Olashore','secondary_school','Iloko-Ijesa','Osun','private',true,true,false,false,true),
  ('Hope Waddell Training Institution','hope-waddell-training-institution','Hope Waddell','secondary_school','Calabar','Cross River','mission',true,true,false,false,true),
  ('Dennis Memorial Grammar School','dennis-memorial-grammar-school','DMGS','secondary_school','Onitsha','Anambra','mission',true,false,false,false,true),
  ('Federal Science and Technical College, Yaba','federal-science-and-technical-college-yaba','FSTC Yaba','technical_school','Yaba','Lagos','federal',false,true,false,true,true),
  ('Federal University of Agriculture, Abeokuta','federal-university-of-agriculture-abeokuta','FUNAAB','university','Abeokuta','Ogun','federal',false,true,true,true,false),
  ('Ladoke Akintola University of Technology','ladoke-akintola-university-of-technology','LAUTECH','university','Ogbomoso','Oyo','state',false,true,true,true,false),
  ('Olabisi Onabanjo University','olabisi-onabanjo-university','OOU','university','Ago-Iwoye','Ogun','state',false,true,true,true,false),
  ('Federal University of Technology, Owerri','federal-university-of-technology-owerri','FUTO','university','Owerri','Imo','federal',false,true,true,true,false),
  ('Michael Okpara University of Agriculture, Umudike','michael-okpara-university-of-agriculture-umudike','MOUAU','university','Umudike','Abia','federal',false,true,true,true,false),
  ('University of Uyo','university-of-uyo','UNIUYO','university','Uyo','Akwa Ibom','federal',false,true,true,true,false),
  ('Usmanu Danfodiyo University','usmanu-danfodiyo-university','UDUS','university','Sokoto','Sokoto','federal',false,true,true,true,false),
  ('University of Maiduguri','university-of-maiduguri','UNIMAID','university','Maiduguri','Borno','federal',false,true,true,true,false),
  ('Federal University of Petroleum Resources, Effurun','federal-university-of-petroleum-resources-effurun','FUPRE','university','Effurun','Delta','federal',false,true,true,true,false),
  ('Delta State University','delta-state-university','DELSU','university','Abraka','Delta','state',false,true,true,true,false),
  ('Rivers State University','rivers-state-university','RSU','university','Port Harcourt','Rivers','state',false,true,true,true,false),
  ('Ambrose Alli University','ambrose-alli-university','AAU','university','Ekpoma','Edo','state',false,true,true,true,false),
  ('Abia State University','abia-state-university','ABSU','university','Uturu','Abia','state',false,true,true,true,false),
  ('Imo State University','imo-state-university','IMSU','university','Owerri','Imo','state',false,true,true,true,false),
  ('Kwara State University','kwara-state-university','KWASU','university','Malete','Kwara','state',false,true,true,true,false),
  ('Nasarawa State University','nasarawa-state-university','NSUK','university','Keffi','Nasarawa','state',false,true,true,true,false),
  ('Pan-Atlantic University','pan-atlantic-university','PAU','university','Ibeju-Lekki','Lagos','private',false,true,true,true,false),
  ('Afe Babalola University','afe-babalola-university','ABUAD','university','Ado-Ekiti','Ekiti','private',false,true,true,true,false),
  ('American University of Nigeria','american-university-of-nigeria','AUN','university','Yola','Adamawa','private',false,true,true,true,false),
  ('Redeemer''s University','redeemer-s-university','RUN','university','Ede','Osun','private',false,true,true,true,false),
  ('Bowen University','bowen-university','Bowen','university','Iwo','Osun','private',false,true,true,true,false),
  ('Landmark University','landmark-university','LMU','university','Omu-Aran','Kwara','private',false,true,true,true,false),
  ('Lead City University','lead-city-university','LCU','university','Ibadan','Oyo','private',false,true,true,true,false),
  ('Benson Idahosa University','benson-idahosa-university','BIU','university','Benin City','Edo','private',false,true,true,true,false),
  ('Federal Polytechnic, Nekede','federal-polytechnic-nekede','Fed Poly Nekede','polytechnic','Owerri','Imo','federal',false,true,true,true,false),
  ('Federal Polytechnic, Bida','federal-polytechnic-bida','Fed Poly Bida','polytechnic','Bida','Niger','federal',false,true,true,true,false),
  ('Federal Polytechnic, Offa','federal-polytechnic-offa','Fed Poly Offa','polytechnic','Offa','Kwara','federal',false,true,true,true,false),
  ('Federal Polytechnic, Ado-Ekiti','federal-polytechnic-ado-ekiti','Fed Poly Ado','polytechnic','Ado-Ekiti','Ekiti','federal',false,true,true,true,false),
  ('Federal Polytechnic, Oko','federal-polytechnic-oko','Fed Poly Oko','polytechnic','Oko','Anambra','federal',false,true,true,true,false),
  ('The Polytechnic, Ibadan','the-polytechnic-ibadan','Poly Ibadan','polytechnic','Ibadan','Oyo','state',false,true,true,true,false),
  ('Moshood Abiola Polytechnic','moshood-abiola-polytechnic','MAPOLY','polytechnic','Abeokuta','Ogun','state',false,true,true,true,false),
  ('Institute of Management and Technology, Enugu','institute-of-management-and-technology-enugu','IMT','polytechnic','Enugu','Enugu','state',false,true,true,true,false),
  ('Rufus Giwa Polytechnic','rufus-giwa-polytechnic','RUGIPO','polytechnic','Owo','Ondo','state',false,true,true,true,false),
  ('Kwara State Polytechnic','kwara-state-polytechnic','Kwara Poly','polytechnic','Ilorin','Kwara','state',false,true,true,true,false)
on conflict (slug) do nothing;

do $$
declare
  v_new text[] := array['federal-university-of-agriculture-abeokuta','ladoke-akintola-university-of-technology','olabisi-onabanjo-university','federal-university-of-technology-owerri','michael-okpara-university-of-agriculture-umudike','university-of-uyo','usmanu-danfodiyo-university','university-of-maiduguri','federal-university-of-petroleum-resources-effurun','delta-state-university','rivers-state-university','ambrose-alli-university','abia-state-university','imo-state-university','kwara-state-university','nasarawa-state-university','pan-atlantic-university','afe-babalola-university','american-university-of-nigeria','redeemer-s-university','bowen-university','landmark-university','lead-city-university','benson-idahosa-university','federal-polytechnic-nekede','federal-polytechnic-bida','federal-polytechnic-offa','federal-polytechnic-ado-ekiti','federal-polytechnic-oko','the-polytechnic-ibadan','moshood-abiola-polytechnic','institute-of-management-and-technology-enugu','rufus-giwa-polytechnic','kwara-state-polytechnic'];
  inst record;
  fac record;
  v_fac_id uuid;
  faculties text[] := array['Arts','Science','Engineering','Social Sciences','Law',
                            'Education','Management Sciences','Environmental Sciences',
                            'Basic Medical Sciences','Clinical Sciences','Agriculture','Pharmacy'];
  f text;
  dept text;
  dept_map jsonb := jsonb_build_object(
    'Arts', jsonb_build_array('English','History & International Studies','Philosophy','Linguistics',
                              'Theatre Arts','Creative Arts','French','Religious Studies','Music'),
    'Science', jsonb_build_array('Computer Science','Mathematics','Physics','Chemistry','Biology',
                                 'Microbiology','Biochemistry','Botany','Zoology','Statistics','Geology'),
    'Engineering', jsonb_build_array('Chemical Engineering','Civil Engineering','Computer Engineering',
                                     'Electrical & Electronics Engineering','Mechanical Engineering',
                                     'Metallurgical & Materials Engineering','Systems Engineering',
                                     'Petroleum & Gas Engineering','Biomedical Engineering'),
    'Social Sciences', jsonb_build_array('Economics','Political Science','Sociology','Psychology',
                                         'Geography','Mass Communication','Social Work','International Relations'),
    'Law', jsonb_build_array('Private & Property Law','Public Law','Commercial & Industrial Law',
                             'Jurisprudence & International Law'),
    'Education', jsonb_build_array('Educational Administration','Adult Education','Human Kinetics & Health Education',
                                   'Science Education','Arts & Social Science Education','Educational Foundations'),
    'Management Sciences', jsonb_build_array('Accounting','Banking & Finance','Business Administration',
                                             'Insurance','Actuarial Science','Employment Relations & HRM','Marketing'),
    'Environmental Sciences', jsonb_build_array('Architecture','Building','Estate Management',
                                                'Quantity Surveying','Surveying & Geoinformatics','Urban & Regional Planning'),
    'Basic Medical Sciences', jsonb_build_array('Anatomy','Physiology','Medical Laboratory Science',
                                                'Nursing Science','Radiography','Physiotherapy'),
    'Clinical Sciences', jsonb_build_array('Medicine & Surgery','Dentistry','Community Health','Nursing'),
    'Agriculture', jsonb_build_array('Agricultural Economics','Animal Science','Crop Science',
                                     'Soil Science','Fisheries','Food Science & Technology'),
    'Pharmacy', jsonb_build_array('Pharmaceutical Chemistry','Pharmacology','Pharmaceutics','Clinical Pharmacy')
  );
begin
  for inst in select id, type from institutions where has_departments and slug = any(v_new) loop
    foreach f in array faculties loop
      insert into institution_faculties (institution_id, name)
      values (inst.id, f)
      on conflict (institution_id, name) do nothing;

      select id into v_fac_id from institution_faculties
       where institution_id = inst.id and name = f;

      for dept in select jsonb_array_elements_text(dept_map->f) loop
        insert into institution_departments (institution_id, faculty_id, name)
        values (inst.id, v_fac_id, dept)
        on conflict (institution_id, name) do nothing;
      end loop;
    end loop;
  end loop;
end $$;
