# Faculty/school -> departments, per institution (keyed by exact directory name).
# UNILAG and Babcock are from their official 2025 lists; the rest follow each
# school's published faculty structure. Set admins can add, rename or remove.

ENG_STD = ["Agricultural and Environmental Engineering","Chemical Engineering","Civil Engineering","Computer Engineering","Electrical and Electronic Engineering","Mechanical Engineering"]

D = {}
D["University of Lagos"] = {
 "Architecture": ["Architecture","Landscape Architecture and Urban Design","Interior Architecture and Design"],
 "Arts": ["English","European Languages and Integration Studies","History and Strategic Studies","Linguistics, African and Asian Studies","Philosophy","Religious Studies"],
 "Basic Clinical Sciences": ["Anatomic and Molecular Pathology","Haematology and Blood Transfusion","Medical Microbiology and Parasitology","Clinical Pathology","Clinical Pharmacology"],
 "Basic Medical Sciences": ["Anatomy","Physiology","Medical Biochemistry","Pharmacology, Therapeutics and Toxicology"],
 "Clinical Sciences": ["Anaesthesia","Community Health and Primary Care","Medicine","Obstetrics and Gynaecology","Ophthalmology","Paediatrics","Psychiatry","Radiation Biology, Radiotherapy and Radiodiagnosis","Surgery"],
 "Communication and Media Studies": ["Mass Communication","Public Relations and Advertising","Journalism, Broadcasting and Media Studies"],
 "Computing and Informatics": ["Computer Science","Intelligent Systems and Robotics","Cybersecurity and Software Engineering"],
 "Creative Arts": ["Music and Sound Production","Theatre Arts and Film Studies","Fine and Applied Arts"],
 "Dental Sciences": ["Child Dental Health","Oral and Maxillofacial Pathology/Biology","Oral and Maxillofacial Surgery","Preventive Dentistry","Restorative Dentistry"],
 "Education": ["Adult Education","Arts Education","Educational Foundations","Educational Management","Human Kinetics and Health Education","Science Education","Social Sciences Education","Technology and Vocational Education"],
 "Engineering": ["Biomedical Engineering","Chemical Engineering","Petroleum and Gas Engineering","Civil and Environmental Engineering","Electrical and Electronics Engineering","Mechanical Engineering","Metallurgical and Materials Engineering","Surveying and Geoinformatics","Systems Engineering"],
 "Environmental Sciences": ["Building","Estate Management","Quantity Surveying","Urban and Regional Planning"],
 "Health Professions": ["Medical Laboratory Science","Nursing Science","Physiotherapy","Radiography"],
 "Law": ["Commercial and Industrial Law","Jurisprudence and International Law","Private and Property Law","Public Law"],
 "Life Sciences": ["Biochemistry","Botany","Cell Biology and Genetics","Marine Science","Microbiology","Zoology","Fisheries and Aquaculture"],
 "Management Sciences": ["Accounting","Actuarial Science and Insurance","Business Administration","Employment Relations and Human Resource Management","Finance"],
 "Pharmacy": ["Clinical Pharmacy and Biopharmacy","Pharmaceutical Chemistry","Pharmaceutical Microbiology and Biotechnology","Pharmaceutics and Pharmaceutical Technology","Pharmacognosy"],
 "Physical and Earth Sciences": ["Chemistry","Geosciences","Mathematics","Physics","Statistics"],
 "Social Sciences": ["Economics","Geography","Library and Information Science","Political Science","Psychology","Social Work","Sociology"],
}
D["Babcock University"] = {
 "School of Computing": ["Computer Science","Information Technology","Software Engineering"],
 "School of Education & Humanities": ["Education","History & International Studies","Languages & Literary Studies","Music & Creative Arts","Religious Studies"],
 "School of Environmental Sciences": ["Architecture","Estate Management"],
 "School of Engineering": ["Civil Engineering","Computer Engineering","Electrical Engineering","Mechanical Engineering"],
 "School of Law & Security Studies": ["Jurisprudence and Public Law","International Law and Security Studies","Private and Commercial Law"],
 "School of Management Sciences": ["Accounting","Business Administration & Marketing","Finance","Information Resources Management"],
 "School of Science & Technology": ["Agriculture & Industrial Technology","Basic Sciences","Microbiology"],
 "Veronica Adeleke School of Social Sciences": ["Economics","Mass Communication","Political Science and Public Administration","Social Work"],
 "School of Allied Health Sciences": ["Medical Laboratory Science","Human Nutrition & Dietetics","Public Health"],
 "School of Basic Clinical Sciences": ["Chemical Pathology","Haematology and Immunology","Histopathology","Medical Microbiology","Pharmacology and Therapeutics"],
 "School of Basic Medical Sciences": ["Anatomy","Biochemistry","Physiology"],
 "School of Clinical Sciences": ["Community Medicine","Internal Medicine","Paediatrics","Obstetrics and Gynaecology","Surgery"],
 "School of Nursing Sciences": ["Adult Health Nursing","Community Health Nursing","Maternal and Child Health Nursing","Psychiatry and Mental Health Nursing"],
}
D["University of Ibadan"] = {
 "Agriculture": ["Agricultural Economics","Agricultural Extension and Rural Development","Agronomy","Animal Science","Crop Protection and Environmental Biology"],
 "Renewable Natural Resources": ["Aquaculture and Fisheries Management","Forest Production and Products","Social and Environmental Forestry","Wildlife and Ecotourism Management"],
 "Arts": ["Arabic and Islamic Studies","Classics","Communication and Language Arts","English","European Studies","History","Linguistics and African Languages","Music","Philosophy","Religious Studies","Theatre Arts"],
 "Science": ["Archaeology and Anthropology","Botany","Chemistry","Geography","Geology","Mathematics","Microbiology","Physics","Statistics","Zoology"],
 "Computing": ["Computer Science","Data and Information Science"],
 "The Social Sciences": ["Economics","Political Science","Psychology","Sociology"],
 "Multidisciplinary Studies": ["Urban and Regional Planning","Peace, Security and Humanitarian Studies"],
 "Education": ["Adult Education","Arts and Social Sciences Education","Counselling and Human Development Studies","Early Childhood and Educational Foundations","Educational Management","Human Kinetics","Health Education","Library, Archival and Information Studies","Science and Technology Education","Special Education"],
 "Law": ["Commercial and Industrial Law","International Law","Private and Property Law","Public Law"],
 "Technology": ["Agricultural and Environmental Engineering","Civil Engineering","Electrical and Electronic Engineering","Food Technology","Industrial and Production Engineering","Mechanical Engineering","Petroleum Engineering","Wood Products Engineering","Automotive Engineering"],
 "Economics and Management Sciences": ["Accounting","Banking and Finance","Business Administration","Marketing"],
 "Pharmacy": ["Clinical Pharmacy and Pharmacy Administration","Pharmaceutical Chemistry","Pharmaceutical Microbiology","Pharmaceutics and Industrial Pharmacy","Pharmacognosy"],
 "Veterinary Medicine": ["Veterinary Anatomy","Veterinary Medicine","Veterinary Microbiology","Veterinary Pathology","Veterinary Pharmacology and Toxicology","Veterinary Physiology and Biochemistry","Veterinary Public Health and Preventive Medicine","Veterinary Surgery and Radiology","Theriogenology"],
 "Basic Medical Sciences": ["Anatomy","Biochemistry","Chemical Pathology","Pharmacology and Therapeutics","Physiology"],
 "Clinical Sciences": ["Anaesthesia","Medicine","Obstetrics and Gynaecology","Ophthalmology","Paediatrics","Psychiatry","Radiology","Surgery"],
 "Public Health": ["Community Medicine","Epidemiology and Medical Statistics","Health Policy and Management","Health Promotion and Education","Environmental Health Sciences","Human Nutrition and Dietetics"],
 "Dentistry": ["Child Oral Health","Oral and Maxillofacial Surgery","Periodontology and Community Dentistry","Restorative Dentistry"],
 "Nursing": ["Nursing"],
 "Basic Clinical Sciences": ["Haematology","Medical Microbiology and Parasitology","Pathology","Physiotherapy","Medical Laboratory Science"],
}
D["Obafemi Awolowo University"] = {
 "Administration and Management Sciences": ["Accounting","Business Administration","Local Government Studies","Management and Accounting","Public Administration"],
 "Agriculture": ["Agricultural Economics","Agricultural Extension and Rural Development","Animal Sciences","Crop Production and Protection","Family, Nutrition and Consumer Sciences","Soil Science and Land Resources Management"],
 "Arts": ["African Languages and Literatures","Dramatic Arts","English","Foreign Languages","History","Linguistics and African Languages","Music","Philosophy","Religious Studies"],
 "Education": ["Adult Education and Lifelong Learning","Arts and Social Sciences Education","Educational Foundations and Counselling","Educational Management","Educational Technology","Physical and Health Education","Science and Technology Education","Special and Continuing Education"],
 "Environmental Design and Management": ["Architecture","Building","Estate Management","Fine and Applied Arts","Quantity Surveying","Urban and Regional Planning"],
 "Law": ["Business Law","International Law","Jurisprudence and Private Law","Public Law"],
 "Pharmacy": ["Clinical Pharmacy and Pharmacy Administration","Drug Research and Production","Pharmaceutical Chemistry","Pharmaceutics","Pharmacognosy","Pharmacology"],
 "Science": ["Biochemistry and Molecular Biology","Botany","Chemistry","Geology","Mathematics","Microbiology","Physics and Engineering Physics","Zoology"],
 "Computing Science and Engineering": ["Computer Science and Engineering","Computer Science with Economics","Computer Science with Mathematics"],
 "Social Sciences": ["Demography and Social Statistics","Economics","Geography","Political Science","Psychology","Sociology and Anthropology"],
 "Technology": ["Agricultural and Environmental Engineering","Chemical Engineering","Civil Engineering","Electronic and Electrical Engineering","Food Science and Technology","Materials Science and Engineering","Mechanical Engineering"],
 "Basic Medical Sciences": ["Anatomy and Cell Biology","Medical Biochemistry","Medical Rehabilitation","Morbid Anatomy and Forensic Medicine","Physiological Sciences","Nursing Science"],
 "Clinical Sciences": ["Anaesthesia","Community Health","Dermatology and Venereology","Medicine","Mental Health","Obstetrics, Gynaecology and Perinatology","Ophthalmology","Orthopaedic Surgery and Traumatology","Paediatrics and Child Health","Radiology","Surgery"],
 "Basic Clinical Sciences": ["Chemical Pathology","Haematology and Immunology","Medical Microbiology and Parasitology","Medical Pharmacology and Therapeutics"],
 "Dentistry": ["Child Dental Health","Oral and Maxillofacial Surgery and Oral Pathology","Preventive and Community Dentistry","Restorative Dentistry"],
}
def uni_generic(extra=None, drop=()):
    d = {
     "Agriculture": ["Agricultural Economics and Extension","Animal Science","Crop Science","Soil Science","Fisheries and Aquaculture"],
     "Arts": ["English and Literary Studies","History and International Studies","Linguistics","Philosophy","Religious Studies","Theatre and Film Studies","Music","Fine and Applied Arts"],
     "Education": ["Adult Education","Arts Education","Educational Foundations","Educational Management","Guidance and Counselling","Human Kinetics and Health Education","Science Education","Social Science Education"],
     "Engineering": ENG_STD + ["Petroleum Engineering","Production Engineering"],
     "Environmental Sciences": ["Architecture","Building","Estate Management","Quantity Surveying","Surveying and Geoinformatics","Urban and Regional Planning"],
     "Law": ["Commercial and Property Law","International and Jurisprudence","Private Law","Public Law"],
     "Management Sciences": ["Accounting","Banking and Finance","Business Administration","Marketing","Public Administration"],
     "Physical Sciences": ["Chemistry","Computer Science","Geology","Mathematics","Physics","Statistics"],
     "Life Sciences": ["Biochemistry","Microbiology","Plant Biology","Zoology"],
     "Social Sciences": ["Economics","Geography","Mass Communication","Political Science","Psychology","Sociology"],
     "Pharmacy": ["Clinical Pharmacy","Pharmaceutical Chemistry","Pharmaceutics","Pharmacognosy","Pharmacology"],
     "Basic Medical Sciences": ["Anatomy","Medical Biochemistry","Physiology","Medical Laboratory Science","Nursing Science"],
     "Clinical Sciences": ["Community Medicine","Medicine","Obstetrics and Gynaecology","Paediatrics","Surgery"],
    }
    for k in drop: d.pop(k, None)
    extra = extra or {}
    owned = {n for v in extra.values() for n in v}
    d = {k: (v if k in extra else [n for n in v if n not in owned]) for k, v in d.items()}
    for k, v in extra.items(): d[k] = v
    return {k: v for k, v in d.items() if v}

D["University of Nigeria, Nsukka"] = uni_generic({
 "Arts": ["Archaeology and Tourism","English and Literary Studies","Fine and Applied Arts","Foreign Languages and Literature","History and International Studies","Linguistics, Igbo and Other Nigerian Languages","Mass Communication","Music","Theatre and Film Studies"],
 "Biological Sciences": ["Biochemistry","Microbiology","Plant Science and Biotechnology","Zoology and Environmental Biology"],
 "Physical Sciences": ["Computer Science","Geology","Mathematics","Physics and Astronomy","Pure and Industrial Chemistry","Statistics"],
 "Engineering": ["Agricultural and Bioresources Engineering","Civil Engineering","Electrical Engineering","Electronic Engineering","Mechanical Engineering","Metallurgical and Materials Engineering","Computer Engineering"],
 "Veterinary Medicine": ["Veterinary Anatomy","Veterinary Medicine","Veterinary Microbiology","Veterinary Pathology","Veterinary Public Health","Veterinary Surgery"],
 "Social Sciences": ["Economics","Geography","Philosophy","Political Science","Psychology","Public Administration and Local Government","Social Work","Sociology and Anthropology"],
 "Business Administration": ["Accountancy","Banking and Finance","Management","Marketing"],
}, drop=("Management Sciences",))
D["Ahmadu Bello University"] = uni_generic({
 "Agriculture": ["Agricultural Economics","Agricultural Extension and Rural Development","Agronomy","Animal Science","Plant Science","Soil Science","Crop Protection"],
 "Physical Sciences": ["Chemistry","Computer Science","Geology","Mathematics","Physics","Statistics"],
 "Life Sciences": ["Biochemistry","Botany","Microbiology","Zoology"],
 "Engineering": ["Agricultural and Bio-Resources Engineering","Chemical Engineering","Civil Engineering","Computer Engineering","Electrical Engineering","Mechanical Engineering","Metallurgical and Materials Engineering","Polymer and Textile Engineering","Water Resources and Environmental Engineering","Automotive Engineering"],
 "Administration": ["Accounting","Business Administration","Local Government and Development Studies","Public Administration","Insurance and Actuarial Science"],
 "Arts": ["Arabic","English and Literary Studies","French","History","Nigerian Languages","Theatre and Performing Arts"],
 "Veterinary Medicine": ["Veterinary Anatomy","Veterinary Medicine","Veterinary Microbiology","Veterinary Pathology","Veterinary Public Health and Preventive Medicine","Veterinary Surgery and Radiology","Theriogenology and Production"],
}, drop=("Management Sciences",))
D["Bayero University Kano"] = uni_generic({
 "Arts and Islamic Studies": ["Arabic","English and Literary Studies","French","History","Islamic Studies","Linguistics and Foreign Languages","Nigerian Languages","Theatre and Performing Arts"],
 "Computing": ["Computer Science","Information Technology","Software Engineering","Cyber Security"],
 "Engineering": ["Agricultural and Environmental Engineering","Civil Engineering","Electrical Engineering","Mechanical Engineering","Mechatronics Engineering","Computer Engineering"],
 "Communication": ["Mass Communication","Information and Media Studies"],
}, drop=("Arts",))
D["University of Benin"] = uni_generic({
 "Engineering": ["Chemical Engineering","Civil Engineering","Computer Engineering","Electrical/Electronic Engineering","Industrial Engineering","Marine Engineering","Mechanical Engineering","Petroleum Engineering","Production Engineering","Structural Engineering","Materials and Metallurgical Engineering"],
 "Physical Sciences": ["Chemistry","Computer Science","Geology","Mathematics","Physics","Statistics"],
 "Life Sciences": ["Biochemistry","Microbiology","Plant Biology and Biotechnology","Animal and Environmental Biology","Optometry"],
 "Dentistry": ["Child Dental Health","Oral and Maxillofacial Surgery","Restorative Dentistry"],
})
D["University of Ilorin"] = uni_generic({
 "Communication and Information Sciences": ["Computer Science","Information and Communication Science","Library and Information Science","Mass Communication","Telecommunication Science"],
 "Engineering and Technology": ["Agricultural and Biosystems Engineering","Biomedical Engineering","Chemical Engineering","Civil Engineering","Computer Engineering","Electrical and Electronics Engineering","Food Engineering","Materials and Metallurgical Engineering","Mechanical Engineering","Water Resources and Environmental Engineering"],
 "Veterinary Medicine": ["Veterinary Anatomy","Veterinary Medicine","Veterinary Microbiology","Veterinary Pathology","Veterinary Surgery"],
}, drop=("Engineering",))
D["University of Port Harcourt"] = uni_generic({
 "Engineering": ["Chemical Engineering","Civil Engineering","Electrical/Electronic Engineering","Gas Engineering","Mechanical Engineering","Petroleum Engineering","Petrochemical Engineering","Environmental Engineering","Marine Engineering","Computer Engineering"],
 "Computing": ["Computer Science","Cyber Security","Software Engineering"],
 "Humanities": ["English Studies","Fine Arts and Design","Foreign Languages and Literature","History and Diplomatic Studies","Linguistics and Communication Studies","Music","Philosophy","Religious and Cultural Studies","Theatre and Film Studies"],
}, drop=("Arts",))
D["University of Calabar"] = uni_generic({
 "Oceanography": ["Marine Biology","Physical Oceanography","Fisheries and Aquaculture"],
 "Arts": ["English and Literary Studies","History and International Studies","Linguistics and Communication Studies","Modern Languages and Translation Studies","Theatre and Media Studies","Philosophy","Religious and Cultural Studies"],
})
D["University of Jos"] = uni_generic({
 "Arts": ["English","History and International Studies","Languages and Linguistics","Religion and Philosophy","Theatre and Film Arts","Music"],
 "Engineering": ["Chemical Engineering","Civil Engineering","Electrical/Electronic Engineering","Mechanical Engineering","Mining Engineering","Computer Engineering"],
})
D["Lagos State University"] = uni_generic({
 "Communication and Media Studies": ["Broadcasting","Journalism","Public Relations and Advertising"],
 "Engineering": ["Chemical and Polymer Engineering","Electronic and Computer Engineering","Mechanical Engineering"],
 "Transport": ["Transport Management","Logistics and Supply Chain Management"],
 "Arts": ["English","Foreign Languages","History and International Studies","Linguistics","Philosophy","Religions and Peace Studies","Theatre Arts and Music","Fine and Applied Arts"],
})
D["Nnamdi Azikiwe University"] = uni_generic({
 "Engineering": ["Agricultural and Bioresources Engineering","Chemical Engineering","Civil Engineering","Electrical Engineering","Electronic and Computer Engineering","Mechanical Engineering","Metallurgical and Materials Engineering","Polymer and Textile Engineering"],
 "Arts": ["English Language and Literature","History and International Studies","Igbo, African and Asian Studies","Linguistics","Modern European Languages","Music","Philosophy","Religion and Human Relations","Theatre and Film Studies","Fine and Applied Arts"],
})
D["Ekiti State University"] = uni_generic()
D["Covenant University"] = {
 "College of Engineering": ["Chemical Engineering","Civil Engineering","Computer Engineering","Electrical and Electronics Engineering","Information and Communication Engineering","Mechanical Engineering","Petroleum Engineering"],
 "College of Science and Technology": ["Architecture","Biochemistry","Biology","Building Technology","Computer Science","Estate Management","Industrial Chemistry","Industrial Mathematics","Industrial Physics","Management Information Systems","Microbiology","Molecular Biology"],
 "College of Management and Social Sciences": ["Accounting","Banking and Finance","Business Management","Economics","Industrial Relations and Human Resource Management","Marketing","Mass Communication","Sociology"],
 "College of Leadership Development Studies": ["International Relations","Policy and Strategic Studies","Political Science","Psychology","English","French"],
}
D["Federal University of Technology, Akure"] = {
 "School of Agriculture and Agricultural Technology": ["Agricultural and Resource Economics","Agricultural Extension and Communication Technology","Animal Production and Health","Crop, Soil and Pest Management","Fisheries and Aquaculture Technology","Forestry and Wood Technology","Ecotourism and Wildlife Management","Food Science and Technology"],
 "School of Engineering and Engineering Technology": ["Agricultural and Environmental Engineering","Civil and Environmental Engineering","Computer Engineering","Electrical and Electronics Engineering","Industrial and Production Engineering","Mechanical Engineering","Metallurgical and Materials Engineering","Mining Engineering","Biomedical Engineering"],
 "School of Environmental Technology": ["Architecture","Building","Estate Management","Industrial Design","Quantity Surveying","Surveying and Geoinformatics","Urban and Regional Planning"],
 "School of Computing": ["Computer Science","Cyber Security","Information Systems","Information Technology","Software Engineering"],
 "School of Physical Sciences": ["Chemistry","Industrial Chemistry","Mathematical Sciences","Physics","Statistics","Meteorology and Climate Science","Marine Science and Technology","Applied Geology","Applied Geophysics","Remote Sensing and GIS"],
 "School of Life Sciences": ["Biochemistry","Biology","Biotechnology","Microbiology"],
 "School of Logistics and Innovation Technology": ["Entrepreneurship","Logistics and Transport Technology","Project Management Technology"],
 "School of Basic Medical Sciences": ["Human Anatomy","Physiology","Medical Laboratory Science"],
}
D["Federal University of Technology, Minna"] = {
 "School of Agriculture and Agricultural Technology": ["Agricultural Economics and Farm Management","Agricultural Extension and Rural Development","Animal Production","Crop Production","Soil Science and Land Management","Water Resources, Aquaculture and Fisheries Technology","Food Science and Technology"],
 "School of Electrical Engineering and Technology": ["Computer Engineering","Electrical and Electronics Engineering","Mechatronics Engineering","Telecommunication Engineering"],
 "School of Infrastructure, Process Engineering and Technology": ["Agricultural and Bioresources Engineering","Chemical Engineering","Civil Engineering","Materials and Metallurgical Engineering","Mechanical Engineering"],
 "School of Environmental Technology": ["Architecture","Building","Estate Management and Valuation","Quantity Surveying","Surveying and Geoinformatics","Urban and Regional Planning"],
 "School of Information and Communication Technology": ["Computer Science","Cyber Security Science","Information Technology","Library and Information Technology"],
 "School of Physical Sciences": ["Chemistry","Geography","Geology","Mathematics","Physics","Statistics"],
 "School of Life Sciences": ["Biochemistry","Microbiology","Plant Biology","Animal Biology"],
 "School of Entrepreneurship and Management Technology": ["Entrepreneurship and Business Studies","Project Management Technology","Transport Management Technology"],
 "School of Science and Technology Education": ["Educational Technology","Industrial and Technology Education","Science Education"],
}

POLY = {
 "School of Engineering": ["Civil Engineering Technology","Computer Engineering Technology","Electrical/Electronic Engineering Technology","Mechanical Engineering Technology","Agricultural and Bio-Environmental Engineering Technology","Chemical Engineering Technology"],
 "School of Environmental Studies": ["Architectural Technology","Building Technology","Estate Management and Valuation","Quantity Surveying","Surveying and Geo-Informatics","Urban and Regional Planning"],
 "School of Applied Sciences": ["Computer Science","Science Laboratory Technology","Statistics","Food Technology","Hospitality Management","Mathematics"],
 "School of Management and Business Studies": ["Accountancy","Banking and Finance","Business Administration and Management","Marketing","Office Technology and Management","Public Administration","Purchasing and Supply"],
 "School of Communication and Information Technology": ["Mass Communication","Library and Information Science"],
 "School of Art and Design": ["Fine and Applied Arts"],
}
def poly(extra=None, drop=()):
    d = {k: list(v) for k, v in POLY.items() if k not in drop}
    for k, v in (extra or {}).items(): d[k] = v
    return d
D["Yaba College of Technology"] = poly({
 "School of Technology": ["Civil Engineering","Computer Engineering","Electrical/Electronic Engineering","Mechanical Engineering","Industrial Maintenance Engineering","Metallurgical Engineering","Marine Engineering","Welding and Fabrication"],
 "School of Art, Design and Printing": ["Fine Art","Industrial Design","Fashion Design and Clothing Technology","Graphics Design","Printing Technology","Photography"],
 "School of Science": ["Computer Science","Science Laboratory Technology","Statistics","Food Technology","Polymer and Textile Technology","Hospitality Management","Mathematics","Agricultural Technology"],
}, drop=("School of Engineering","School of Art and Design","School of Applied Sciences"))
D["Auchi Polytechnic"] = poly({
 "School of Art and Industrial Design": ["Fine Art","Graphic Design","Textile Design","Ceramics","Sculpture","Painting","Fashion Design"],
 "School of Engineering": ["Civil Engineering Technology","Computer Engineering Technology","Electrical/Electronic Engineering Technology","Mechanical Engineering Technology","Agricultural Engineering Technology","Chemical Engineering Technology","Mineral and Petroleum Resources Engineering Technology"],
}, drop=("School of Art and Design",))
D["Federal Polytechnic, Ilaro"] = poly({
 "School of Engineering": ["Civil Engineering Technology","Computer Engineering Technology","Electrical/Electronic Engineering Technology","Mechanical Engineering Technology","Agricultural and Bio-Environmental Engineering Technology"],
 "School of Pure and Applied Sciences": ["Computer Science","Science Laboratory Technology","Statistics","Food Technology","Hospitality Management Technology","Leisure and Tourism Management","Nutrition and Dietetics"],
}, drop=("School of Applied Sciences",))
D["Kaduna Polytechnic"] = poly({
 "College of Engineering": ["Agricultural Engineering","Chemical Engineering","Civil Engineering","Computer Engineering","Electrical Engineering","Mechanical Engineering","Metallurgical Engineering","Mineral Resources Engineering","Water Resources Engineering"],
 "College of Science and Technology": ["Applied Science","Computer Science","Statistics","Textile Technology","Printing Technology","Food Technology"],
 "College of Business and Management Studies": ["Accountancy","Banking and Finance","Business Administration and Management","Marketing","Office Technology and Management","Public Administration","Purchasing and Supply","Insurance"],
 "College of Environmental Studies": ["Architectural Technology","Building Technology","Estate Management","Quantity Surveying","Surveying and Geo-Informatics","Urban and Regional Planning","Cartography"],
 "College of Administrative and Social Studies": ["Mass Communication","Library and Information Science","Social Development"],
}, drop=tuple(POLY.keys()))
D["Lagos State Polytechnic"] = poly({
 "School of Engineering": ["Civil Engineering Technology","Computer Engineering Technology","Electrical/Electronic Engineering Technology","Mechanical Engineering Technology","Chemical Engineering Technology"],
 "School of Technology": ["Computer Science","Science Laboratory Technology","Statistics","Food Technology","Hospitality Management"],
 "School of Part-Time Studies": [],
}, drop=("School of Applied Sciences",))
D["Lagos State Polytechnic"].pop("School of Part-Time Studies")

COE = {
 "School of Arts and Social Sciences": ["Christian Religious Studies","Economics","Geography","History","Islamic Studies","Political Science","Social Studies","Fine and Applied Arts","Music","Theatre Arts"],
 "School of Languages": ["English","French","Arabic","Hausa","Igbo","Yoruba"],
 "School of Sciences": ["Biology","Chemistry","Computer Science","Integrated Science","Mathematics","Physics","Physical and Health Education"],
 "School of Vocational and Technical Education": ["Agricultural Education","Business Education","Home Economics","Technical Education"],
 "School of Education": ["Adult and Non-Formal Education","Early Childhood Care Education","Educational Psychology","Guidance and Counselling","Primary Education Studies","Special Education","Curriculum and Instruction"],
}
D["Adeniran Ogunsanya College of Education"] = {k: [x for x in v if x not in ("Hausa","Igbo")] for k, v in COE.items()}
D["Federal College of Education, Zaria"] = {k: [x for x in v if x not in ("Yoruba",)] for k, v in COE.items()}

D["Government Technical College, Agidingbi"] = {
 "Engineering Trades": ["Electrical Installation and Maintenance","Radio, Television and Electronics","Motor Vehicle Mechanics","Fabrication and Welding","Machine Woodworking","Refrigeration and Air Conditioning","Plumbing and Pipe Fitting"],
 "Building Trades": ["Bricklaying and Concrete Work","Carpentry and Joinery","Painting and Decorating","Building Drawing"],
 "Business and Computing": ["Computer Craft Practice","Office Practice","Book Keeping"],
 "Art and Design": ["Garment Making","Graphic Design","Photography"],
}
