import type { LocaleCode, TranslationDict, TranslationEntry } from "@/lib/phase7-helpers";

type BuiltinTuple = [id: string, en: string, pt: string, tet: string];

/**
 * Comprehensive 4-language UI dictionary (Indonesian, English, Portuguese, Tetun)
 * covering Sidebar, Topbar, Dashboard, Forms, Tables, Buttons, Statuses, and Common Labels.
 * Entries saved in DB `custom_translations` ALWAYS take higher priority and override these defaults.
 */
const BUILTIN_LABELS: readonly BuiltinTuple[] = [
  // ==================== SHELL & TOPBAR ====================
  ["Ringkasan", "Overview", "Visão Geral", "Rezumu"],
  ["Cari modul...", "Search module...", "Pesquisar módulo...", "Buka módulu..."],
  ["Filter menu...", "Filter menu...", "Filtrar menu...", "Filtra menu..."],
  ["Semua Lembaga", "All Schools", "Todas as Unidades", "Unidade Hotu"],
  ["Bahasa Antarmuka", "Interface Language", "Idioma da Interface", "Lian Interfase"],
  ["Antrean Tindakan", "Action Queue", "Fila de Ações", "Lista Asaun"],
  ["Semua antrean bersih. Tidak ada tindakan tertunda.", "All clear. No pending actions.", "Tudo limpo. Nenhuma ação pendente.", "Hotu moos ona. La iha asaun pendente."],
  ["Profil & Sandi", "Profile & Password", "Perfil e Senha", "Perfil no Senha"],
  ["Keluar dari Sistem", "Sign Out", "Sair do Sistema", "Sai husi Sistema"],
  ["Keluar dari sistem", "Sign Out", "Sair do Sistema", "Sai husi Sistema"],
  ["Export PDF", "Export PDF", "Exportar PDF", "Esporta PDF"],
  ["Monitoring KBM", "Class Monitoring", "Monitoramento de Aulas", "Monitorizasaun Aula"],
  ["Buka Kiosk", "Open Kiosk", "Abrir Quiosque", "Loke Kiosk"],
  ["Beralih Unit Lembaga", "Switch School Unit", "Trocar Unidade Escolar", "Troka Unidade Eskola"],

  // ==================== SIDEBAR SECTIONS ====================
  ["Dashboard Utama", "Main Dashboard", "Painel Principal", "Painel Prinsipál"],
  ["Master Data", "Master Data", "Dados Mestres", "Dadus Prinsipál"],
  ["Manajemen KBM", "Academic Operations", "Gestão Acadêmica", "Jestaun Akadémika"],
  ["Manajemen Keuangan", "Finance & Accounting", "Gestão Financeira", "Jestaun Finanseira"],
  ["Manajemen Operasional", "Operations", "Gestão Operacional", "Jestaun Operasionál"],
  ["Manajemen Tata Usaha", "Administration", "Secretaria Escolar", "Administrasaun Eskola"],
  ["Pengaturan Sistem", "System Settings", "Configurações do Sistema", "Konfigurasaun Sistema"],
  ["Pintasan Portal", "Portal Shortcuts", "Atalhos dos Portais", "Atallu Portál"],
  ["Pengaturan Akun", "Account Settings", "Configurações da Conta", "Konfigurasaun Konta"],

  // ==================== SIDEBAR GROUPS ====================
  ["Data Institusi", "Institution Data", "Dados da Instituição", "Dadus Instituisaun"],
  ["Data Kurikulum", "Curriculum Data", "Dados Curriculares", "Dadus Kuríkulu"],
  ["Peserta Didik & PTK", "Students & Staff", "Alunos e Equipe", "Estudante no Funsionáriu"],
  ["Jadwal & Presensi", "Schedule & Attendance", "Horários e Presença", "Oráriu no Prezensa"],
  ["Asesmen & Evaluasi", "Assessment & Grading", "Avaliação e Notas", "Avaliasaun no Valor"],
  ["Laporan Akademik", "Academic Reports", "Relatórios Acadêmicos", "Relatóriu Akadémiku"],
  ["Administrasi Pembayaran", "Fee Administration", "Administração de Pagamentos", "Administrasaun Pagamentu"],
  ["Bisnis & Koperasi", "Canteen & Store", "Cantina e Negócios", "Kantína no Kooperativa"],
  ["Smart Accounting", "Smart Accounting", "Contabilidade Inteligente", "Kontabilidade Matenek"],
  ["Keamanan & Front Desk", "Security & Front Desk", "Segurança e Recepção", "Seguransa no Resepsaun"],
  ["Perpustakaan Digital", "Digital Library", "Biblioteca Digital", "Biblioteka Dijitál"],
  ["Sarana Prasarana", "Facilities & Assets", "Infraestrutura e Bens", "Fasilidade no Sasán"],
  ["Bimbingan Konseling", "Student Counseling", "Orientação Educacional", "Akompañamentu Estudante"],
  ["E-Office & Persuratan", "E-Office & Letters", "E-Office e Correspondência", "E-Office no Karta"],
  ["Human Resources (HRD)", "Human Resources (HR)", "Recursos Humanos (RH)", "Rekursu Umanu (RH)"],
  ["Admisi & PPDB", "Admissions (PPDB)", "Admissões e Matrículas", "Admisaun no Matríkula"],
  ["Portal Website (CMS)", "Website Portal (CMS)", "Portal Web (CMS)", "Portál Website (CMS)"],
  ["Konfigurasi Sistem", "System Configuration", "Configuração do Sistema", "Konfigurasaun Sistema"],
  ["Otorisasi Akses", "Access Control", "Controle de Acesso", "Kontrolu Asesu"],
  ["Utilitas Pemeliharaan Sistem", "System Maintenance", "Manutenção do Sistema", "Manutensaun Sistema"],
  ["Akses Portal (View As)", "Portal Access (View As)", "Acesso aos Portais", "Asesu Portál"],

  // ==================== SIDEBAR LEAF MENUS ====================
  ["Dasbor Integrasi", "Executive Dashboard", "Painel Executivo", "Painel Ezekutivu"],
  ["Smart Kalender", "Smart Calendar", "Calendário Escolar", "Kalendáriu Eskolár"],
  ["Manajemen Yayasan", "Foundation Management", "Gestão da Fundação", "Jestaun Fundasaun"],
  ["Profil Lembaga", "School Profiles", "Perfil das Unidades", "Perfil Unidade"],
  ["Tahun Pelajaran", "Academic Years", "Ano Letivo", "Tinan Akadémiku"],
  ["Rombel / Kelas", "Classrooms", "Turmas / Salas", "Klase / Turma"],
  ["Data Ruangan", "Rooms", "Salas e Espaços", "Sala sira"],
  ["Mata Pelajaran", "Subjects", "Disciplinas", "Matéria sira"],
  ["Slot Jam Pelajaran", "Lesson Time Slots", "Horários de Aula", "Oras Aula"],
  ["Penugasan Guru", "Teaching Assignments", "Atribuição de Docentes", "Atribuisaun Profesór"],
  ["Buku Induk Siswa", "Student Registry", "Cadastro de Alunos", "Rejistu Estudante"],
  ["Data Siswa per Kelas", "Students by Class", "Alunos por Turma", "Estudante tuir Klase"],
  ["Data Guru & PTK", "Teachers & Staff", "Professores e Equipe", "Profesór no Funsionáriu"],
  ["Data Alumni", "Alumni Directory", "Ex-Alunos (Alumni)", "Dadus Alumni"],
  ["Jadwal Pelajaran", "Class Timetable", "Grade de Horários", "Oráriu Aula"],
  ["Generate Jadwal (Auto)", "Auto-Generate Schedule", "Gerar Horário Automático", "Kria Oráriu Automátiku"],
  ["Jam Operasional", "Operating Hours", "Horário de Funcionamento", "Oras Operasionál"],
  ["Absensi Siswa", "Student Attendance", "Presença de Alunos", "Prezensa Estudante"],
  ["Monitoring Izin Siswa", "Leave Requests", "Monitoramento de Licenças", "Monitorizasaun Lisensa"],
  ["Bank Soal (CBT)", "Question Bank (CBT)", "Banco de Questões (CBT)", "Banku Pergunta (CBT)"],
  ["Jadwal Ujian Online", "Online Exam Schedule", "Agenda de Provas Online", "Oráriu Ezame Online"],
  ["Monitoring Ujian", "Exam Proctoring", "Monitoramento de Provas", "Monitorizasaun Ezame"],
  ["Nilai & Analisis CBT", "CBT Scores & Analytics", "Notas e Análises CBT", "Valor no Análize CBT"],
  ["Rapor Digital", "Digital Report Cards", "Boletim Digital", "Relatóriu Valor Dijitál"],
  ["Leger Nilai Kelas", "Class Grade Ledger", "Planilha de Notas", "Lista Valor Klase"],
  ["Cetak Rapor Siswa", "Print Report Cards", "Imprimir Boletim", "Imprime Relatóriu Valor"],
  ["Rekap Presensi Siswa", "Attendance Recap", "Resumo de Presença", "Rezumu Prezensa"],
  ["Detail Absensi Siswa", "Student Attendance Detail", "Detalhe de Presença", "Detallu Prezensa Estudante"],
  ["Rekap Jurnal KBM", "Teaching Journal Recap", "Resumo do Diário de Aula", "Rezumu Diáriu Aula"],
  ["Kinerja & Disiplin Guru", "Teacher Performance", "Desempenho Docente", "Dezempeñu Profesór"],
  ["Dasbor Keuangan", "Finance Dashboard", "Painel Financeiro", "Painel Finanseiru"],
  ["Loket Transaksi", "Payment Counter", "Caixa de Pagamentos", "Kaixa Pagamentu"],
  ["Buat Tagihan Siswa", "Create Student Bills", "Gerar Cobranças", "Kria Konta Estudante"],
  ["Verifikasi Online", "Online Verification", "Verificação Online", "Verifikasaun Online"],
  ["Komponen Tarif", "Fee Components", "Itens de Cobrança", "Komponente Tarifa"],
  ["Setting Tarif Cerdas", "Smart Fee Matrix", "Matriz de Tarifas", "Konfigurasaun Tarifa"],
  ["Tabungan Siswa", "Student Savings", "Poupança de Alunos", "Poupansa Estudante"],
  ["Manajemen Dana Kantin", "Canteen Fund Management", "Gestão Financeira Cantina", "Jestaun Osan Kantína"],
  ["Sistem POS Kantin", "Canteen POS", "PDV da Cantina", "Sistema POS Kantína"],
  ["Chart of Account (CoA)", "Chart of Accounts (CoA)", "Plano de Contas (CoA)", "Planu Konta (CoA)"],
  ["Buku Kas (In/Out)", "Cash Book (In/Out)", "Livro Caixa (Entradas/Saídas)", "Livru Kaixa"],
  ["Jurnal Umum", "General Journal", "Diário Contábil", "Jornál Jerál"],
  ["Buku Besar", "General Ledger", "Livro Razão", "Livru Boot"],
  ["Laporan Laba Rugi", "Income Statement", "Demonstrativo de Resultados", "Relatóriu Lukru no Lakon"],
  ["Laporan Neraca", "Balance Sheet", "Balanço Patrimonial", "Balansu Patrimoniál"],
  ["Laporan Arus Kas", "Cash Flow Statement", "Fluxo de Caixa", "Fluksu Kaixa"],
  ["Realisasi Anggaran", "Budget Realization", "Realização Orçamentária", "Realizasaun Orsamentu"],
  ["Monitor Gerbang", "Gate Monitor", "Monitor de Portaria", "Monitor Portaria"],
  ["Monitor Scan QR", "QR Scan Monitor", "Monitor de Leitura QR", "Monitor Scan QR"],
  ["Buku Tamu Terpadu", "Digital Guestbook", "Livro de Visitas", "Livru Vizitante"],
  ["Layar Kiosk", "Kiosk Screen", "Tela do Quiosque", "Ekran Kiosk"],
  ["Sirkulasi Peminjaman", "Book Circulation", "Circulação e Empréstimos", "Empréstimu Livru"],
  ["Katalog Buku Cetak", "Print Book Catalog", "Catálogo de Livros", "Katálogu Livru"],
  ["Katalog E-Book", "E-Book Catalog", "Catálogo de E-Books", "Katálogu E-Book"],
  ["Upload E-Book", "Upload E-Book", "Enviar E-Book", "Subar E-Book"],
  ["Kategori & Rak", "Categories & Shelves", "Categorias e Estantes", "Kategoria no Estante"],
  ["Laporan & Denda", "Reports & Fines", "Relatórios e Multas", "Relatóriu no Multa"],
  ["Inventaris Aset", "Asset Inventory", "Inventário de Bens", "Inventáriu Sasán"],
  ["Peminjaman Barang", "Equipment Loans", "Empréstimo de Equipamentos", "Empréstimu Sasán"],
  ["Laporan Kondisi Aset", "Asset Condition Report", "Relatório de Condição", "Relatóriu Kondisaun Sasán"],
  ["Kategori Aset", "Asset Categories", "Categorias de Bens", "Kategoria Sasán"],
  ["Dasbor BK", "Counseling Dashboard", "Painel de Orientação", "Painel Akompañamentu"],
  ["Catat Kasus Siswa", "Log Student Case", "Registrar Ocorrência", "Rejista Kazu Estudante"],
  ["Master Tata Tertib", "Conduct Rules", "Regras Disciplinares", "Regra Disiplina"],
  ["Arsip Surat Masuk", "Incoming Mail", "Correspondência Recebida", "Karta Tama"],
  ["Arsip Surat Keluar", "Outgoing Mail", "Correspondência Enviada", "Karta Sai"],
  ["Templat Dokumen", "Document Templates", "Modelos de Documentos", "Modelu Dokumentu"],
  ["Kategori Surat", "Mail Categories", "Categorias de Documentos", "Kategoria Karta"],
  ["Siaran Komunikasi (WA)", "WhatsApp Broadcast", "Transmissão WhatsApp", "Mensajen WhatsApp"],
  ["Penggajian (Payroll)", "Payroll", "Folha de Pagamento", "Saláriu (Payroll)"],
  ["Rekap Kehadiran PTK", "Staff Attendance Recap", "Resumo de Presença Equipe", "Rezumu Prezensa Funsionáriu"],
  ["Dasbor PPDB", "Admissions Dashboard", "Painel de Admissões", "Painel Admisaun"],
  ["Verifikasi Pendaftar", "Applicant Verification", "Verificação de Inscritos", "Verifikasaun Kandidatu"],
  ["Seleksi & Zonasi", "Selection & Zoning", "Seleção e Zoneamento", "Selesaun no Zonamentu"],
  ["Gelombang Pendaftaran", "Admission Waves", "Fases de Inscrição", "Faze Inskrisaun"],
  ["Ujian Seleksi (CBT)", "Admission Exam (CBT)", "Prova de Seleção (CBT)", "Ezame Selesaun (CBT)"],
  ["Slider Tampilan", "Hero Sliders", "Banners da Página", "Slider Pájina"],
  ["Program Unggulan", "Featured Programs", "Programas em Destaque", "Programa Prinsipál"],
  ["Berita & Artikel Publik", "News & Articles", "Notícias e Artigos", "Notísia no Artigu"],
  ["Halaman Profil Web", "Web Profile Pages", "Páginas Institucionais", "Pájina Perfil Web"],
  ["Struktur Organisasi Web", "Organization Structure", "Estrutura Organizacional", "Estrutura Organizasaun"],
  ["Moderasi Mading Siswa", "Student Wall Moderation", "Moderação do Mural", "Moderasaun Murál Estudante"],
  ["Setting KKM", "Passing Grade (KKM)", "Nota Mínima (KKM)", "Valor Mínimu (KKM)"],
  ["Setting E-Rapor", "E-Report Settings", "Configuração do Boletim", "Konfigurasaun Relatóriu"],
  ["Wali Murid", "Parents / Guardians", "Pais e Responsáveis", "Inan-Aman / Responsável"],
  ["Master Komponen Gaji", "Salary Components", "Componentes Salariais", "Komponente Saláriu"],
  ["Aturan Perpustakaan", "Library Rules", "Regras da Biblioteca", "Regra Biblioteka"],
  ["Desain Kop Surat", "Letterhead Design", "Design de Cabeçalho", "Dezeñu Karta"],
  ["Setting Syarat PPDB", "Admission Requirements", "Requisitos de Admissão", "Rekizitu Admisaun"],
  ["Identitas Aplikasi", "Application Identity", "Identidade do Aplicativo", "Identidade Aplikasaun"],
  ["Tema Dasbor", "Dashboard Theme", "Tema do Painel", "Tema Painel"],
  ["Manajemen Akun Pengguna", "User Accounts", "Gestão de Usuários", "Jestaun Uzuáriu"],
  ["Manajemen Role & Akses", "Roles & Permissions", "Perfis e Permissões", "Papél no Permisaun"],
  ["Koneksi WhatsApp API", "WhatsApp API Connection", "Conexão API WhatsApp", "Koneksaun WhatsApp API"],
  ["Bersihkan Cache", "Clear Cache", "Limpar Cache", "Hamoos Cache"],
  ["Perbaiki Storage Link", "Repair Storage Link", "Reparar Link de Arquivos", "Hadia Storage Link"],
  ["Jalankan Migrasi DB", "Run DB Migration", "Executar Migração DB", "Halao Migrasaun DB"],
  ["Backup Otomatis Sistem", "System Backup", "Backup do Sistema", "Backup Sistema"],
  ["Custom Translations", "Custom Translations", "Traduções Personalizadas", "Tradusaun Personalizadu"],
  ["Portal Pengajar", "Teacher Portal", "Portal do Professor", "Portál Profesór"],
  ["Portal Siswa", "Student Portal", "Portal do Aluno", "Portál Estudante"],
  ["QR Presensi Saya", "My Attendance QR", "Meu QR de Presença", "Ha'u-nia QR Prezensa"],
  ["Portal Orang Tua / Wali", "Parent Portal", "Portal dos Pais", "Portál Inan-Aman"],
  ["Portal PPDB Siswa", "Applicant Portal", "Portal do Candidato", "Portál Kandidatu"],

  // ==================== DASHBOARD CARDS, LABELS & CONTROLS ====================
  ["Siswa Aktif", "Active Students", "Estudantes Ativos", "Estudante Ativu"],
  ["Guru & PTK Aktif", "Active Teachers & Staff", "Professores e Equipe Ativos", "Profesór no Funsionáriu Ativu"],
  ["Rombel Kelas", "Classrooms", "Turmas Ativas", "Klase Ativu"],
  ["Rata-rata Kehadiran", "Average Attendance", "Média de Presença", "Média Prezensa"],
  ["Pemasukan Bulan Ini", "Monthly Revenue", "Receita deste Mês", "Rendimentu Fulan Ne'e"],
  ["Total Tunggakan SPP", "Total Unpaid Tuition", "Total de Mensalidades em Aberto", "Totál SPP Seidauk Selu"],
  ["Kehadiran per Rombel", "Attendance per Class", "Presença por Turma", "Prezensa tuir Klase"],
  ["Kehadiran siswa hari ini per kelas", "Today's student attendance by class", "Presença dos alunos hoje por turma", "Prezensa estudante ohin tuir klase"],
  ["Belum ada data rombel atau siswa aktif pada cakupan unit ini.", "No active classrooms or students in this unit scope yet.", "Ainda não há turmas ou alunos ativos nesta unidade.", "Seidauk iha dadus klase ka estudante ativu iha unidade ne'e."],
  ["Komposisi Kehadiran", "Attendance Breakdown", "Composição de Presença", "Kompozisaun Prezensa"],
  ["Distribusi status hari ini", "Today's status distribution", "Distribuição de status hoje", "Distribuisaun estadu ohin"],
  ["Siswa", "Students", "Alunos", "Estudante"],
  ["PTK", "Staff", "Equipe", "Funsionáriu"],
  ["Hadir", "Present", "Presente", "Prezente"],
  ["hadir", "present", "presente", "prezente"],
  ["Terlambat", "Late", "Atrasado", "Atrazadu"],
  ["Izin / Sakit", "Excused / Sick", "Licença / Doente", "Lisensa / Moras"],
  ["Alpa", "Absent", "Falta", "Falta"],
  ["Belum ada presensi hari ini", "No attendance recorded today", "Nenhuma presença registrada hoje", "Seidauk iha prezensa ohin"],
  ["Lihat detail", "View details", "Ver detalhes", "Haree detallu"],
  ["Detail", "Details", "Detalhes", "Detallu"],
  ["Aksi Cepat", "Quick Actions", "Ações Rápidas", "Asaun Lalais"],
  ["Sesuai hak akses", "Based on your permissions", "Conforme suas permissões", "Tuir ita-nia permisaun"],
  ["Kelola Siswa", "Manage Students", "Gerenciar Alunos", "Jere Estudante"],
  ["Input Presensi", "Record Attendance", "Registrar Presença", "Rejista Prezensa"],
  ["Loket Kasir SPP", "Tuition Cashier", "Caixa de Mensalidades", "Kaixa SPP"],
  ["Export Laporan", "Export Reports", "Exportar Relatórios", "Esporta Relatóriu"],
  ["Terkumpul", "Collected", "Arrecadado", "Kobra ona"],
  ["Tunggakan", "Arrears", "Em aberto", "Seidauk selu"],
  ["Total tagihan:", "Total billed:", "Total faturado:", "Totál konta:"],
  ["Koleksi SPP:", "Tuition Collection:", "Cobrança de Mensalidades:", "Kolesaun SPP:"],
  ["Rata-rata", "Average", "Média", "Média"],
  ["Yayasan (Semua Unit)", "Foundation (All Units)", "Fundação (Todas as Unidades)", "Fundasaun (Unidade Hotu)"],
  ["Dashboard Eksekutif Yayasan ·", "Foundation Executive Dashboard ·", "Painel Executivo da Fundação ·", "Painel Ezekutivu Fundasaun ·"],
  ["Live KBM", "Live Classes", "Aulas ao Vivo", "Aula Agora"],
  ["Lembaga", "Schools", "Unidades", "Unidade"],
  ["Rombel", "Classes", "Turmas", "Klase"],
  ["Belum ada rombel kelas.", "No classrooms yet.", "Nenhuma turma cadastrada.", "Seidauk iha klase."],
  ["Kelola lembaga", "Manage schools", "Gerenciar unidades", "Jere unidade"],
  ["lunas", "paid", "pago", "selu ona"],
  ["Aktivitas Terbaru", "Recent Activity", "Atividades Recentes", "Atividade Foun"],
  ["Riwayat presensi, pembayaran, dan aktivitas akun terbaru", "Latest attendance, payment, and account activity logs", "Histórico recente de presença, pagamentos e conta", "Istória prezensa, pagamentu, no atividade foun"],
  ["Semua", "All", "Todos", "Hotu"],
  ["Presensi", "Attendance", "Presença", "Prezensa"],
  ["Keuangan", "Finance", "Financeiro", "Finanseiru"],
  ["Audit", "Audit", "Auditoria", "Auditoria"],
  ["Ringkasan Yayasan", "Foundation Summary", "Resumo da Fundação", "Rezumu Fundasaun"],
  ["Unit & Rombel", "Units & Classes", "Unidades e Turmas", "Unidade no Klase"],
  ["Demografi", "Demographics", "Demografia", "Demografia"],
  ["Status Modul", "Module Status", "Status dos Módulos", "Estadu Módulu"],
  ["Belum ada aktivitas tercatat.", "No activity recorded yet.", "Nenhuma atividade registrada ainda.", "Seidauk iha atividade rejistadu."],
  ["Pengguna Aktif (15 Menit)", "Active Users (15 Min)", "Usuários Ativos (15 Min)", "Uzuáriu Ativu (Minutu 15)"],
  ["Komposisi Gender Siswa", "Student Gender Ratio", "Distribuição por Gênero", "Kompozisaun Jéneru Estudante"],
  ["Laki-laki", "Male", "Masculino", "Mane"],
  ["Perempuan", "Female", "Feminino", "Feto"],
  ["Online Sekarang", "Online Now", "Online Agora", "Online Agora"],

  // ==================== COMMON HEADERS, FORMS, TABLES & BUTTONS ====================
  ["Manajemen Lembaga", "School Management", "Gestão de Unidades", "Jestaun Unidade Eskola"],
  ["Manajemen Tahun Ajaran", "Academic Year Management", "Gestão do Ano Letivo", "Jestaun Tinan Akadémiku"],
  ["Manajemen Siswa", "Student Management", "Gestão de Alunos", "Jestaun Estudante"],
  ["Manajemen Role & Hak Akses", "Roles & Access Management", "Gestão de Perfis e Acessos", "Jestaun Papél no Asesu"],
  ["Tambah Sekolah", "Add School", "Adicionar Unidade", "Aumenta Eskola"],
  ["Tambah Unit Sekolah", "Add School Unit", "Adicionar Unidade Escolar", "Aumenta Unidade Eskola"],
  ["Tambah Baru", "Add New", "Adicionar Novo", "Aumenta Foun"],
  ["Tambah User", "Add User", "Adicionar Usuário", "Aumenta Uzuáriu"],
  ["Buat Role Khusus", "Create Custom Role", "Criar Perfil Personalizado", "Kria Papél Espesiál"],
  ["Tambah Kunci Bahasa", "Add Translation Key", "Adicionar Chave de Tradução", "Aumenta Xave Tradusaun"],
  ["Siswa Baru", "New Student", "Novo Aluno", "Estudante Foun"],
  ["Kelola User", "Manage Users", "Gerenciar Usuários", "Jere Uzuáriu"],
  ["Simpan", "Save", "Salvar", "Rai"],
  ["Simpan Data", "Save Data", "Salvar Dados", "Rai Dadus"],
  ["Simpan Perubahan", "Save Changes", "Salvar Alterações", "Rai Mudansa"],
  ["Simpan Sekolah", "Save School", "Salvar Unidade", "Rai Eskola"],
  ["Simpan Role", "Save Role", "Salvar Perfil", "Rai Papél"],
  ["Simpan Terjemahan", "Save Translation", "Salvar Tradução", "Rai Tradusaun"],
  ["Batal", "Cancel", "Cancelar", "Kansela"],
  ["Edit", "Edit", "Editar", "Edita"],
  ["Hapus", "Delete", "Excluir", "Hamoos"],
  ["Ya, Hapus", "Yes, Delete", "Sim, Excluir", "Sin, Hamoos"],
  ["Aktif", "Active", "Ativo", "Ativu"],
  ["Tidak Aktif", "Inactive", "Inativo", "La Ativu"],
  ["Nonaktif", "Inactive", "Inativo", "La Ativu"],
  ["Aktifkan", "Activate", "Ativar", "Ativa"],
  ["Nonaktifkan", "Deactivate", "Desativar", "Dezativa"],
  ["Cari", "Search", "Buscar", "Buka"],
  ["Aksi", "Actions", "Ações", "Asaun"],
  ["Status", "Status", "Status", "Estadu"],
  ["Nama Sekolah", "School Name", "Nome da Escola", "Naran Eskola"],
  ["Nama Sekolah / Unit *", "School / Unit Name *", "Nome da Escola / Unidade *", "Naran Eskola / Unidade *"],
  ["Lembaga / Sekolah", "School / Institution", "Unidade / Escola", "Unidade / Eskola"],
  ["Sekolah / Lembaga *", "School / Institution *", "Escola / Unidade *", "Eskola / Unidade *"],
  ["Unit Lembaga", "School Unit", "Unidade Escolar", "Unidade Eskola"],
  ["Jenjang", "Level", "Nível", "Nível"],
  ["Jenjang *", "Level *", "Nível *", "Nível *"],
  ["Jam Operasional", "Operating Hours", "Horário de Funcionamento", "Oras Operasionál"],
  ["Jam Masuk *", "Start Time *", "Hora de Entrada *", "Oras Tama *"],
  ["Jam Pulang *", "End Time *", "Hora de Saída *", "Oras Sai *"],
  ["Alamat Lengkap", "Full Address", "Endereço Completo", "Enderesu Kompletu"],
  ["Lokasi Peta / Zonasi", "Map Location / Zoning", "Localização / Zoneamento", "Lokalizasaun Mapa"],
  ["Latitude Peta", "Map Latitude", "Latitude", "Latitude Mapa"],
  ["Longitude Peta", "Map Longitude", "Longitude", "Longitude Mapa"],
  ["Radius Zona (m)", "Zone Radius (m)", "Raio da Zona (m)", "Rádiu Zona (m)"],
  ["Peta Penentuan Lokasi Sekolah", "School Location Map Picker", "Mapa de Localização da Escola", "Mapa Lokalizasaun Eskola"],
  ["Lokasi Saya (GPS)", "My Location (GPS)", "Minha Localização (GPS)", "Ha'u-nia Lokalizasaun (GPS)"],
  ["Akun", "Accounts", "Contas", "Konta"],
  ["Tahun Ajaran", "Academic Year", "Ano Letivo", "Tinan Akadémiku"],
  ["Semester", "Semester", "Semestre", "Semestre"],
  ["Semester *", "Semester *", "Semestre *", "Semestre *"],
  ["Semester Ganjil", "Odd Semester (1st)", "1º Semestre", "Semestre 1 (Ganjil)"],
  ["Semester Genap", "Even Semester (2nd)", "2º Semestre", "Semestre 2 (Genap)"],
  ["Semua Unit", "All Units", "Todas as Unidades", "Unidade Hotu"],
  ["Semua Kelas", "All Classes", "Todas as Turmas", "Klase Hotu"],
  ["Semua Grup", "All Groups", "Todos os Grupos", "Grupu Hotu"],
  ["Pilih Semua", "Select All", "Selecionar Tudo", "Hili Hotu"],
  ["Hanya VIEW", "VIEW Only", "Somente VIEW", "VIEW De'it"],
  ["Kosongkan", "Clear All", "Limpar Tudo", "Hamoos Hotu"],
  ["Buka Semua", "Expand All", "Expandir Tudo", "Loke Hotu"],
  ["Tutup Semua", "Collapse All", "Recolher Tudo", "Taka Hotu"],
  ["Role Khusus", "Custom Role", "Perfil Personalizado", "Papél Espesiál"],
  ["Cakupan", "Scope", "Escopo", "Área"],
  ["Hak Akses", "Permissions", "Permissões", "Permisaun"],
  ["Pengguna", "Users", "Usuários", "Uzuáriu"],
  ["Total Role Khusus", "Total Custom Roles", "Total de Perfis", "Totál Papél Espesiál"],
  ["Role Aktif", "Active Roles", "Perfis Ativos", "Papél Ativu"],
  ["Akun Terpasang", "Assigned Accounts", "Contas Vinculadas", "Konta Liga"],
  ["Export CSV", "Export CSV", "Exportar CSV", "Esporta CSV"],
  ["Import", "Import", "Importar", "Importa"],
  ["Print", "Print", "Imprimir", "Imprime"],
  ["Scan QR Siswa", "Scan Student QR", "Escanear QR Aluno", "Scan QR Estudante"],
  ["QR dari Guru", "Teacher QR", "QR do Professor", "QR husi Profesór"],
  ["Tap Kartu RFID", "Tap RFID Card", "Cartão RFID", "Tap Kartaun RFID"],
  ["Input Manual", "Manual Entry", "Entrada Manual", "Input Manuál"],
  ["Rekap Bulanan / Semester", "Monthly / Semester Recap", "Resumo Mensal / Semestral", "Rezumu Fulan / Semestre"],
  ["Export / Cetak QR Siswa", "Export / Print Student QR", "Exportar / Imprimir QR Aluno", "Esporta / Imprime QR Estudante"],
  ["Mulai Scan Kamera", "Start Camera Scan", "Iniciar Câmera", "Komesa Scan Kámera"],
  ["Tutup Kamera", "Stop Camera", "Fechar Câmera", "Taka Kámera"],
  ["Nama Lengkap", "Full Name", "Nome Completo", "Naran Kompletu"],
  ["Tanggal", "Date", "Data", "Data"],
  ["Waktu", "Time", "Horário", "Oras"],
  ["Tipe", "Type", "Tipo", "Tipu"],
  ["Keterangan", "Notes", "Observações", "Nota"],
  ["Sumber", "Source", "Origem", "Fonte"],
  ["Kelas", "Class", "Turma", "Klase"],
  ["Alamat", "Address", "Endereço", "Enderesu"],
  ["Belum Atur", "Not Set", "Não Definido", "Seidauk Konfigura"],
  ["Key Kode", "Key Code", "Código Chave", "Kódigu Xave"],
  ["Grup", "Group", "Grupo", "Grupu"],
  ["Key & Grup", "Key & Group", "Chave e Grupo", "Xave no Grupu"],
  ["Pengaturan Multi-Unit", "Multi-Unit Configuration", "Configuração Multi-Unidade", "Konfigurasaun Multi-Unidade"],
  ["Setiap unit lembaga memiliki pengaturan jam operasional, koordinat geofencing, dan kuota PPDB masing-masing secara terisolasi.", "Each school unit maintains its own isolated operating hours, geofencing coordinates, and admission quotas.", "Cada unidade escolar possui seus próprios horários, coordenadas de geofencing e vagas de admissão de forma isolada.", "Unidade eskola ida-idak iha nia oras operasionál, koordenada geofencing, no kuota admisaun ketak-ketak."],

  // ==================== PUBLIC BERANDA, HEADER & FOOTER ====================
  ["SPMB / PPDB", "Admissions", "Admissões / PPDB", "Admisaun / PPDB"],
  ["Informasi", "Information", "Informações", "Informasaun"],
  ["Profil Yayasan", "Foundation Profile", "Perfil da Fundação", "Perfil Fundasaun"],
  ["Hubungi Kami", "Contact Us", "Fale Conosco", "Kontaktu Ami"],
  ["Daftar SPMB", "Apply Now", "Inscrever-se", "Rejista Agora"],
  ["Daftar SPMB Online", "Apply Online", "Inscrição Online", "Rejista Online"],
  ["Masuk Portal", "Portal Login", "Entrar no Portal", "Tama Portál"],
  ["Masuk Portal Sekolah", "Sign In to School Portal", "Entrar no Portal Escolar", "Tama Portál Eskola"],
  ["Buka Portal", "Open Portal", "Abrir Portal", "Loke Portál"],
  ["Buka Portal Saya", "Open My Portal", "Abrir Meu Portal", "Loke Ha'u-nia Portál"],
  ["Buka Portal Anda", "Open Your Portal", "Abrir Seu Portal", "Loke Ita-nia Portál"],
  ["Portal Saya", "My Portal", "Meu Portal", "Ha'u-nia Portál"],
  ["Masuk", "Sign In", "Entrar", "Tama"],
  ["Tautan Cepat", "Quick Links", "Links Rápidos", "Ligasaun Lalais"],
  ["Lembaga Naungan", "Affiliated Schools", "Unidades Vinculadas", "Unidade Eskola sira"],
  ["Berita & Agenda", "News & Schedule", "Notícias e Agenda", "Notísia no Ajenda"],
  ["PPDB Online", "Online Admissions", "Matrícula Online", "Admisaun Online"],
  ["Kontak & Sekretariat", "Contact & Office", "Contato e Secretaria", "Kontaktu no Sekretariadu"],
  ["Halaman Kontak & Lokasi", "Contact & Location Page", "Página de Contato e Localização", "Pájina Kontaktu no Lokalizasaun"],
  ["Pengelolaan akademik, kehadiran, dan administrasi keuangan untuk seluruh unit pendidikan yayasan.", "Academic management, attendance, and financial administration across all foundation school units.", "Gestão acadêmica, presença e administração financeira para todas as unidades da fundação.", "Jestaun akadémika, prezensa, no administrasaun finanseira ba unidade edukasaun hotu."],
  ["Yayasan Pendidikan Terpadu", "Integrated Education Foundation", "Fundação de Educação Integrada", "Fundasaun Edukasaun Integradu"],
  ["Sistem Manajemen Sekolah", "School Management System", "Sistema de Gestão Escolar", "Sistema Jestaun Eskolár"],

  // Beranda Hero, Agenda Card & Quick Dock
  ["Agenda & Statistik Sekolah", "School Schedule & Statistics", "Agenda e Estatísticas Escolares", "Ajenda no Estatístika Eskola"],
  ["Unit", "Units", "Unidades", "Unidade"],
  ["Guru & PTK", "Teachers & Staff", "Professores e Equipe", "Profesór no Funsionáriu"],
  ["Agenda Terdekat", "Upcoming Schedule", "Próximos Eventos", "Ajenda Besik"],
  ["Semua agenda", "All events", "Toda a agenda", "Ajenda hotu"],
  ["Belum ada agenda terdekat yang dipublikasikan.", "No upcoming events published yet.", "Ainda não há próximos eventos publicados.", "Seidauk iha ajenda besik ne'ebé publika ona."],
  ["Info PPDB", "Admissions Info", "Info Admissões", "Info Admisaun"],
  ["Program", "Programs", "Programas", "Programa"],
  ["Kabar Berita", "Latest News", "Notícias", "Notísia Foun"],
  ["Pengumuman", "Announcements", "Comunicados", "Anúnsiu"],
  ["Agenda", "Schedule", "Agenda", "Ajenda"],
  ["Mading", "Student Wall", "Mural Escolar", "Murál"],
  ["Smart System", "Smart System", "Sistema Inteligente", "Sistema Matenek"],

  // Beranda Sections & CTAs
  ["Kurikulum Terintegrasi", "Integrated Curriculum", "Currículo Integrado", "Kuríkulu Integradu"],
  ["Program Keunggulan", "Featured Programs", "Programas de Excelência", "Programa Prinsipál"],
  ["Lihat Profil Lembaga", "View School Profiles", "Ver Perfil das Unidades", "Haree Perfil Unidade"],
  ["Data program unggulan belum dipublikasikan di CMS.", "Featured program data has not been published yet.", "Dados de programas em destaque ainda não publicados.", "Dadus programa prinsipál seidauk publika."],
  ["Pimpinan Yayasan", "Foundation Leadership", "Diretoria da Fundação", "Lideransa Fundasaun"],
  ["Ketua Yayasan", "Foundation Chair", "Presidente da Fundação", "Prezidente Fundasaun"],
  ["Pesan Pimpinan", "Leadership Message", "Mensagem da Direção", "Mensajen Lideransa"],
  ["Membangun Pendidikan yang Tertib, Transparan & Berkarakter", "Building Orderly, Transparent & Character-Driven Education", "Construindo uma Educação Organizada, Transparente e com Valores", "Hari'i Edukasaun ne'ebé Organizadu, Transparente no iha Karáter"],
  ["Baca Profil & Visi Misi", "Read Profile & Vision/Mission", "Ler Perfil e Visão/Missão", "Lee Perfil no Vizaun Misaun"],
  ["Pusat Informasi & Kegiatan", "Information & Activity Hub", "Central de Informações e Atividades", "Sentru Informasaun no Atividade"],
  ["Kabar Berita, Pengumuman & Agenda Kegiatan", "News, Announcements & Activity Schedule", "Notícias, Comunicados e Agenda de Eventos", "Notísia, Anúnsiu no Ajenda Atividade"],
  ["Lihat Semua Informasi", "View All Information", "Ver Todas as Informações", "Haree Informasaun Hotu"],
  ["Kabar Berita & Artikel", "News & Articles", "Notícias e Artigos", "Notísia no Artigu"],
  ["Berita Utama", "Featured Story", "Destaque", "Notísia Prinsipál"],
  ["Berita", "News", "Notícia", "Notísia"],
  ["Baca selengkapnya", "Read more", "Ler mais", "Lee liután"],
  ["Belum ada kabar berita yang diterbitkan.", "No news stories published yet.", "Nenhuma notícia publicada ainda.", "Seidauk iha notísia ne'ebé publika ona."],
  ["Berita dan artikel resmi sekolah yang dipublikasikan melalui CMS akan muncul di sini.", "Official school news and articles published through the CMS will appear here.", "Notícias e artigos oficiais da escola publicados pelo CMS aparecerão aqui.", "Notísia no artigu ofisiál eskola nian ne'ebé publika liuhusi CMS sei mosu iha ne'e."],
  ["Belum ada pengumuman terbaru saat ini.", "No recent announcements at this time.", "Nenhum comunicado recente no momento.", "Seidauk iha anúnsiu foun agora daudaun."],
  ["Agenda Kegiatan", "Event Schedule", "Agenda de Atividades", "Ajenda Atividade"],
  ["Kalender Akademik", "Academic Calendar", "Calendário Acadêmico", "Kalendáriu Akadémiku"],
  ["Libur Akademik", "Academic Holiday", "Feriado Escolar", "Feriadu Akadémiku"],
  ["Belum ada agenda terdekat yang terjadwal.", "No upcoming events scheduled yet.", "Nenhum evento próximo agendado.", "Seidauk iha ajenda besik ne'ebé marka ona."],
  ["Buka Pusat Informasi", "Open Information Center", "Abrir Central de Informações", "Loke Sentru Informasaun"],
  ["Tutup", "Close", "Fechar", "Taka"],
  ["Kreativitas & Literasi", "Creativity & Literacy", "Criatividade e Leitura", "Kriatividade no Literasia"],
  ["Mading Karya Siswa", "Student Creative Wall", "Mural de Trabalhos dos Alunos", "Murál Obra Estudante"],
  ["Lihat Galeri Karya", "View Work Gallery", "Ver Galeria de Trabalhos", "Haree Galeria Obra"],
  ["Belum ada karya mading siswa yang dipublikasikan saat ini.", "No student wall works published yet.", "Nenhum trabalho publicado no mural no momento.", "Seidauk iha obra murál estudante ne'ebé publika."],
  ["Pendaftaran peserta didik baru dilakukan secara daring melalui portal SPMB dengan verifikasi berkas digital dan pengumuman seleksi yang terpantau langsung oleh orang tua.", "New student admission is conducted online through the SPMB portal with digital document verification and real-time selection tracking for parents.", "A inscrição de novos alunos é feita online pelo portal SPMB, com verificação digital de documentos e acompanhamento em tempo real pelos pais.", "Inskrisaun estudante foun halo online liuhusi portál SPMB ho verifikasaun dokumentu dijitál no akompañamentu diretu husi inan-aman."],
  ["Info Pendaftaran", "Admission Info", "Info de Inscrição", "Info Inskrisaun"],
  ["Informasi Pendaftaran", "Admission Information", "Informações de Inscrição", "Informasaun Inskrisaun"],
  ["Jadwal gelombang pendaftaran terbaru dapat dipantau pada halaman SPMB.", "Latest admission wave schedules can be monitored on the SPMB page.", "Os horários das fases de inscrição podem ser acompanhados na página SPMB.", "Oráriu faze inskrisaun foun bele haree iha pájina SPMB."],
  ["Jenjang Pendidikan", "Education Levels", "Níveis de Ensino", "Nível Edukasaun"],
  ["Detail Semua Unit", "View All Units", "Detalhes das Unidades", "Detallu Unidade Hotu"],
  ["Resmi", "Official", "Oficial", "Ofisiál"],
  ["Belum diisi", "Not set", "Não preenchido", "Seidauk preenxe"],
  ["Layanan Digital Terpadu", "Integrated Digital Services", "Serviços Digitais Integrados", "Servisu Dijitál Integradu"],
  ["Ekosistem Manajemen Sekolah dalam Satu Portal", "Complete School Management Ecosystem in One Portal", "Ecossistema Completo de Gestão Escolar em Um Só Portal", "Ekosistema Jestaun Eskolár iha Portál Ida De'it"],
  ["Pilih modul di sisi kiri untuk melihat cakupan layanan kehadiran, akademik, keuangan, pembukuan, dan komunikasi sekolah.", "Select a module on the left to explore attendance, academic, finance, accounting, and school communication services.", "Selecione um módulo à esquerda para explorar serviços de presença, acadêmico, financeiro, contabilidade e comunicação escolar.", "Hili módulu iha parte karuk hodi haree servisu prezensa, akadémiku, finanseiru, kontabilidade, no komunikasaun eskola."],
  ["Data Terkini", "Live Data", "Dados Atualizados", "Dadus Atualizadu"],
  ["CAKUPAN LAYANAN UTAMA", "CORE SERVICE COVERAGE", "ABRANGÊNCIA DOS SERVIÇOS", "KOBERTURA SERVISU PRINSIPÁL"],
  ["Belum ada catatan terbaru pada layanan ini.", "No recent records for this service.", "Nenhum registro recente neste serviço.", "Seidauk iha rejistu foun iha servisu ne'e."],
  ["Belum ada konfigurasi layanan sekolah.", "No school service configuration yet.", "Nenhuma configuração de serviço escolar ainda.", "Seidauk iha konfigurasaun servisu eskola."],
  ["Tata Kelola Yayasan", "Foundation Governance", "Governança da Fundação", "Governasaun Fundasaun"],
  ["Akses Teratur untuk Setiap Peran", "Structured Access for Every Role", "Acesso Organizado para Cada Função", "Asesu Organizadu ba Papél Ida-idak"],
  ["Pimpinan, bendahara, guru, siswa, dan orang tua mengakses layanan sesuai tanggung jawab masing-masing unit.", "Leaders, treasurers, teachers, students, and parents access services tailored to each unit's responsibilities.", "Diretores, tesoureiros, professores, alunos e pais acessam serviços conforme a responsabilidade de cada unidade.", "Líder, tezoureiru, profesór, estudante, no inan-aman asesu servisu tuir responsabilidade unidade ida-idak."],

  // Beranda Showcase Modules, Metrics, Logs & Pillars
  ["Unit Terintegrasi", "Integrated Units", "Unidades Integradas", "Unidade Integradu"],
  ["Gerbang Presensi", "Attendance Gate", "Portaria de Presença", "Portaria Prezensa"],
  ["Mode Akses", "Access Mode", "Modo de Acesso", "Modu Asesu"],
  ["Terkendali", "Controlled", "Controlado", "Kontroladu"],
  ["Rombel & Mapel", "Classes & Subjects", "Turmas e Disciplinas", "Klase no Matéria"],
  ["Pendidik & PTK", "Educators & Staff", "Docentes e Equipe", "Profesór no Funsionáriu"],
  ["Unit Layanan", "Service Units", "Unidades Atendidas", "Unidade Servisu"],
  ["Kanal Bayar", "Payment Channels", "Canais de Pagamento", "Kanál Pagamentu"],
  ["Loket & Online", "Counter & Online", "Caixa e Online", "Kaixa no Online"],
  ["Layanan Siswa", "Student Services", "Serviços ao Aluno", "Servisu Estudante"],
  ["Tabungan & Kantin", "Savings & Canteen", "Poupança e Cantina", "Poupansa no Kantína"],
  ["Standar Jurnal", "Journal Standard", "Padrão Contábil", "Padraun Jornál"],
  ["Cakupan Unit", "Unit Coverage", "Abrangência", "Kobertura Unidade"],
  ["Laporan Utama", "Core Reports", "Relatórios Principais", "Relatóriu Prinsipál"],
  ["Neraca & L/R", "Balance & P&L", "Balanço e DRE", "Balansu no Lukru"],
  ["Cakupan Info", "Audience Scope", "Público-Alvo", "Alvu Informasaun"],
  ["Wali & PTK", "Parents & Staff", "Pais e Equipe", "Inan-Aman no Equipa"],
  ["Penerima", "Recipients", "Destinatários", "Destinatáriu"],
  ["Per Unit", "Per Unit", "Por Unidade", "Tuir Unidade"],
  ["Status Kanal", "Channel Status", "Status do Canal", "Estadu Kanál"],
  ["Terotorisasi", "Authorized", "Autorizado", "Autorizadu"],
  ["AKTIF", "ACTIVE", "ATIVO", "ATIVU"],
  ["AMAN", "SECURE", "SEGURO", "SEGURU"],
  ["Pencatatan kehadiran siswa & PTK per unit sekolah", "Student & staff attendance tracking per school unit", "Registro de presença de alunos e equipe por unidade escolar", "Rejistu prezensa estudante no funsionáriu tuir unidade eskola"],
  ["Buku tamu digital dan pemantauan kunjungan gerbang", "Digital guestbook and gate visitor monitoring", "Livro de visitas digital e monitoramento da portaria", "Livru vizitante dijitál no monitorizasaun portaria"],
  ["Data kehadiran terproteksi berdasarkan hak akses peran", "Attendance data protected by role-based access control", "Dados de presença protegidos por controle de acesso", "Dadus prezensa protejidu tuir direitu asesu papél"],
  ["Penjadwalan KBM, jurnal harian, dan penilaian CBT", "Class scheduling, daily journals, and CBT grading", "Grade de aulas, diário diário e avaliações CBT", "Oráriu aula, diáriu loron-loron, no avaliasaun CBT"],
  ["Pengelolaan KKM, kenaikan kelas, dan arsip kelulusan", "Passing grades, class promotion, and graduation records", "Gestão de médias, aprovação de turma e arquivo de conclusão", "Jestaun KKM, sa'e klase, no arkivu graduasaun"],
  ["Materi ajar dan pengumpulan tugas digital siswa", "Learning materials and digital assignment submissions", "Materiais de aula e envio digital de tarefas", "Materiál aula no submissaun tarefa dijitál estudante"],
  ["Administrasi tagihan rutin dan verifikasi transfer wali", "Recurring tuition billing and parent transfer verification", "Gestão de mensalidades e verificação de transferências", "Administrasaun konta rutina no verifikasaun transferénsia"],
  ["Pencatatan setoran dan penarikan tabungan siswa", "Student savings deposit and withdrawal tracking", "Registro de depósitos e saques da poupança escolar", "Rejistu depózitu no foti osan poupansa estudante"],
  ["Seluruh transaksi tercatat otomatis dan diaudit per unit", "All transactions auto-recorded and audited per unit", "Todas as transações registradas e auditadas por unidade", "Transasaun hotu rejista automátiku no audita tuir unidade"],
  ["Bagan akun terstruktur per unit dan konsolidasi yayasan", "Structured chart of accounts per unit and foundation-wide", "Plano de contas estruturado por unidade e consolidado", "Planu konta estruturadu tuir unidade no fundasaun"],
  ["Pembukuan otomatis terintegrasi dari loket dan penggajian", "Automated bookkeeping synced from cashier and payroll", "Contabilidade automática integrada ao caixa e à folha", "Kontabilidade automátika liga husi kaixa no saláriu"],
  ["Laba Rugi, Neraca, Arus Kas, dan Realisasi Anggaran", "Income Statement, Balance Sheet, Cash Flow & Budget", "DRE, Balanço, Fluxo de Caixa e Realização Orçamentária", "Lukru no Lakon, Balansu, Fluksu Kaixa no Orsamentu"],
  ["Pengumuman resmi sekolah dan agenda akademik", "Official school announcements and academic schedules", "Comunicados oficiais da escola e agenda acadêmica", "Anúnsiu ofisiál eskola no ajenda akadémika"],
  ["Pembaruan informasi seleksi dan pendaftaran peserta didik", "Admission selection and student registration updates", "Atualizações de seleção e matrícula de novos alunos", "Atualizasaun selesaun no inskrisaun estudante foun"],
  ["Pengiriman terbatas hanya oleh petugas berwenang", "Sending restricted strictly to authorized personnel", "Envio restrito apenas a operadores autorizados", "Haruka mensajen restritu ba ofisiál autorizadu de'it"],

  // Seeded Beranda Sliders, Programs, Modules, Pillars & CMS
  ["PENERIMAAN PESERTA DIDIK BARU 2026/2027", "NEW STUDENT ADMISSIONS 2026/2027", "ADMISSÃO DE NOVOS ALUNOS 2026/2027", "ADMISAUN ESTUDANTE FOUN 2026/2027"],
  ["Pendaftaran Siswa Baru Jenjang SD, SMP, dan SMA Telah Dibuka", "New Student Registration for Elementary, Junior & Senior High Is Open", "Inscrições Abertas para Ensino Fundamental e Médio", "Inskrisaun Estudante Foun ba Nível SD, SMP no SMA Loke Ona"],
  ["Daftar mudah melalui Portal PPDB online dengan verifikasi berkas digital dan pemeringkatan transparan.", "Apply easily via the online Admissions Portal with digital verification and transparent ranking.", "Inscreva-se facilmente pelo Portal PPDB online com verificação digital e classificação transparente.", "Rejista fásil liuhusi Portál PPDB online ho verifikasaun dokumentu dijitál no klasifikasaun transparente."],
  ["PROGRAM AKADEMIK TERPADU", "INTEGRATED ACADEMIC PROGRAM", "PROGRAMA ACADÊMICO INTEGRADO", "PROGRAMA AKADÉMIKU INTEGRADU"],
  ["Pembelajaran Berbasis Proyek, Literasi Digital & Penguatan Karakter", "Project-Based Learning, Digital Literacy & Character Building", "Aprendizagem por Projetos, Letramento Digital e Formação de Valores", "Aprendizajen Bazeia ba Projetu, Literasia Dijitál no Karáter"],
  ["Menyiapkan lulusan berdaya saing tinggi menuju perguruan tinggi negeri dan unggulan nasional.", "Preparing competitive graduates for top national and public universities.", "Preparando formandos competitivos para as melhores universidades.", "Prepara graduadu kompetitivu ba universidade públika no di'ak liu."],
  ["Profil Unit Sekolah", "School Unit Profiles", "Perfil das Unidades", "Perfil Unidade Eskola"],
  ["LAYANAN ORANG TUA TRANSPARAN", "TRANSPARENT PARENT SERVICES", "SERVIÇOS TRANSPARENTES AOS PAIS", "SERVISU TRANSPARENTE BA INAN-AMAN"],
  ["Pantau Presensi Gerbang & Tagihan Sekolah Secara Langsung", "Monitor Gate Attendance & School Billing in Real Time", "Acompanhe a Presença na Portaria e Mensalidades em Tempo Real", "Monitoriza Prezensa Portaria no Konta Eskola Diretamente"],
  ["Notifikasi kehadiran harian, rapor belajar, serta pembayaran nontunai dalam satu portal wali.", "Daily attendance alerts, report cards, and cashless payments in one parent portal.", "Notificações diárias de presença, boletins e pagamentos digitais no portal dos pais.", "Notifikasaun prezensa loron-loron, relatóriu valor, no pagamentu dijitál iha portál inan-aman."],
  ["Kurikulum Merdeka & Literasi Numerasi", "Independent Curriculum & Numeracy Literacy", "Currículo Moderno e Letramento Numérico", "Kuríkulu Merdeka no Literasia Numerasia"],
  ["Penguatan asesmen formatif dan pembelajaran terdiferensiasi di seluruh kelas SD, SMP, dan SMA.", "Strengthening formative assessment and differentiated learning across all grade levels.", "Fortalecimento da avaliação formativa e aprendizagem diferenciada em todas as séries.", "Hametin avaliasaun formativa no aprendizajen diferensiadu iha klase hotu."],
  ["100% Terakreditasi A", "100% A-Accredited", "100% Acreditado Nível A", "100% Akreditadu A"],
  ["Tahfidz Al-Quran & Pembinaan Akhlak Harian", "Character Education & Daily Moral Guidance", "Formação Moral e Orientação Ética Diária", "Formasaun Morál no Edukasaun Karáter Loron-Loron"],
  ["Program pembiasaan ibadah, tadarus pagi, dan evaluasi capaian hafalan terstruktur.", "Structured daily character habits, morning reflection, and progress evaluation.", "Programa diário de valores, reflexão matinal e acompanhamento estruturado.", "Programa loron-loron ba karakter, reflesaun dadeer, no avaliasaun estruturadu."],
  ["Klub Olimpiade Sains & Informatika Terpadu", "Integrated Science Olympiad & Informatics Club", "Clube de Olimpíadas de Ciências e Informática", "Klube Olimpíada Siénsia no Informátika"],
  ["Bimbingan intensif OSN, robotika dasar, dan pengembangan proyek sains terapan.", "Intensive science olympiad coaching, robotics fundamentals, and applied science projects.", "Treinamento intensivo de olimpíadas, robótica básica e projetos científicos.", "Treinamentu intensivu olimpíada siénsia, robótika bázika, no projetu siénsia."],
  ["28 Medali Kota/Provinsi", "28 Regional Medals", "28 Medalhas Regionais", "Medalla 28 Rejionál"],
  ["Kelas Bahasa Inggris & Public Speaking", "English & Public Speaking Class", "Aulas de Inglês e Oratória", "Klase Lian Inglés no Ko'alia Públiku"],
  ["Praktik komunikasi aktif mingguan, debat pelajar, dan literasi karya tulis.", "Weekly active communication practice, student debates, and academic writing.", "Prática semanal de comunicação ativa, debates estudantis e redação.", "Prátika komunikasaun ativa semana-semana, debate estudante, no hakerek."],
  ["3 Sesi / Pekan", "3 Sessions / Week", "3 Sessões / Semana", "Sesaun 3 / Semana"],
  ["AKADEMIK", "ACADEMIC", "ACADÊMICO", "AKADÉMIKU"],
  ["KEAGAMAAN", "CHARACTER", "VALORES", "KARÁTER"],
  ["RISET & TEKNOLOGI", "RESEARCH & TECH", "PESQUISA E TECNOLOGIA", "PESKIZA NO TEKNOLOJIA"],
  ["BAHASA", "LANGUAGE", "IDIOMAS", "LIAN"],
  ["PIMPINAN", "LEADERSHIP", "DIREÇÃO", "LIDERANSA"],
  ["KEPALA_UNIT", "UNIT HEAD", "DIRETOR DE UNIDADE", "DIRETOR UNIDADE"],
  ["Multi-Unit Sekolah", "Multi-Unit Schools", "Múltiplas Unidades Escolares", "Multi-Unidade Eskola"],
  ["Pemisahan data SD, SMP, SMA, dan Pesantren yang rapi dalam satu konsol pimpinan yayasan.", "Clean data separation across all school levels in one unified foundation console.", "Separação organizada de dados entre todas as unidades em um único painel da fundação.", "Separasaun dadus eskola hotu ne'ebé organizadu iha painel ida de'it."],
  ["20 Peran Akses Terpisah", "20 Isolated Access Roles", "20 Perfis de Acesso Isolados", "Papél Asesu 20 Ketak-Ketak"],
  ["Hak akses teratur mulai dari Ketua Yayasan, Kepala Sekolah, Bendahara, Guru, Satpam, hingga Orang Tua.", "Structured access from Foundation Chair, Principals, Treasurers, Teachers, Security, to Parents.", "Permissões organizadas para Diretoria, Diretores, Tesoureiros, Professores, Portaria e Pais.", "Direitu asesu organizadu husi Prezidente, Diretor, Tezoureiru, Profesór, Seguransa to'o Inan-Aman."],
  ["Layanan Sekolah Menyeluruh", "End-to-End School Services", "Serviços Escolares Completos", "Servisu Eskolár Kompletu"],
  ["Jadwal pelajaran otomatis, presensi kartu RFID, ujian komputer, rapor digital, tagihan SPP, pembukuan, dan penggajian PTK.", "Automated timetables, RFID/QR attendance, CBT exams, digital reports, billing, accounting, and payroll.", "Horários automáticos, presença RFID/QR, provas CBT, boletim digital, mensalidades, contabilidade e folha.", "Oráriu automátiku, prezensa RFID/QR, ezame CBT, relatóriu dijitál, konta SPP, kontabilidade no saláriu."],
  ["Riwayat Aktivitas & Keamanan", "Activity History & Security", "Histórico de Atividades e Segurança", "Istória Atividade no Seguransa"],
  ["Setiap proses masuk, perubahan hak akses, dan pencatatan transaksi tersimpan lengkap beserta waktu kejadian.", "Every login, permission update, and transaction is logged completely with timestamps.", "Todo login, alteração de permissão e transação fica registrado com data e hora.", "Login hotu, mudansa permisaun, no transasaun rejista kompletu ho oras akontese."],
  ["Presensi Gerbang RFID & QR", "RFID & QR Gate Attendance", "Presença Portaria RFID e QR", "Prezensa Portaria RFID no QR"],
  ["PRESENSI", "ATTENDANCE", "PRESENÇA", "PREZENSA"],
  ["Pindai kartu pelajar cepat dengan kabar otomatis ke wali murid", "Fast student card scanning with instant notifications to parents", "Leitura rápida de cartão estudantil com aviso automático aos pais", "Scan kartaun estudante lalais ho notifikasaun automátika ba inan-aman"],
  ["Mendukung pembaca kartu RFID di gerbang, kode QR pos satpam, dan pencatatan harian per unit sekolah.", "Supports gate RFID readers, security post QR codes, and daily per-unit tracking.", "Suporta leitores RFID na portaria, códigos QR e registro diário por unidade escolar.", "Suporta leitor RFID iha portaria, kódigu QR, no rejistu loron-loron tuir unidade eskola."],
  ["Akademik & Jadwal Pelajaran", "Academics & Class Timetables", "Acadêmico e Grade Horária", "Akadémiku no Oráriu Aula"],
  ["Penyusunan jadwal bebas bentrok, rombel, dan jam mengajar guru", "Conflict-free timetable generation, classrooms, and teacher schedules", "Montagem de horários sem conflitos, turmas e carga horária docente", "Kria oráriu la xoke malu, klase, no oras hanorin profesór"],
  ["Atur jadwal kelas lintas jenjang, pantau kegiatan belajar harian, serta kelola kalender akademik yayasan.", "Manage schedules across levels, monitor daily classes, and coordinate the academic calendar.", "Organize horários entre níveis, acompanhe as aulas diárias e gerencie o calendário escolar.", "Organiza oráriu klase nível hotu, monitoriza aula loron-loron, no jere kalendáriu akadémiku."],
  ["Tagihan SPP & Tabungan Santri", "Tuition Billing & Student Savings", "Mensalidades e Poupança Escolar", "Konta SPP no Poupansa Estudante"],
  ["Tagihan SPP & Tabungan Siswa", "Tuition Billing & Student Savings", "Mensalidades e Poupança Escolar", "Konta SPP no Poupansa Estudante"],
  ["KEUANGAN", "FINANCE", "FINANCEIRO", "FINANSEIRU"],
  ["Tarif SPP berjenjang, loket kasir sekolah, dan tabungan siswa", "Tiered tuition rates, school payment counter, and student savings", "Tarifas de mensalidade por nível, caixa escolar e poupança dos alunos", "Tarifa SPP tuir nível, kaixa eskola, no poupansa estudante"],
  ["Kelola pos biaya tiap unit, buat tagihan bulanan massal, verifikasi transfer wali murid, dan catat saldo tabungan.", "Manage fee items per unit, generate bulk monthly bills, verify transfers, and track savings.", "Gerencie taxas por unidade, gere cobranças mensais, verifique transferências e acompanhe poupanças.", "Jere kustu unidade ida-idak, kria konta fulan-fulan, verifika transferénsia, no rejista poupansa."],
  ["Pembukuan & Akun Keuangan", "Accounting & Chart of Accounts", "Contabilidade e Plano de Contas", "Kontabilidade no Planu Konta"],
  ["PEMBUKUAN", "ACCOUNTING", "CONTABILIDADE", "KONTABILIDADE"],
  ["Daftar akun keuangan yayasan terhubung langsung ke pos biaya", "Foundation chart of accounts linked directly to fee categories", "Plano de contas da fundação conectado diretamente às taxas escolares", "Lista konta finanseira fundasaun liga diretu ba kategoria kustu"],
  ["Struktur pembukuan pendidikan yang memetakan penerimaan SPP, uang gedung, seragam, hingga simpanan tabungan.", "Education accounting structure mapping tuition, building fees, uniforms, and student savings.", "Estrutura contábil escolar mapeando mensalidades, matrículas, uniformes e poupanças.", "Estrutura kontabilidade edukasaun ne'ebé liga SPP, farda, no poupansa estudante."],
  ["Direktori PTK & Siaran WhatsApp", "Staff Directory & WhatsApp Broadcast", "Equipe e Transmissão WhatsApp", "Funsionáriu no Mensajen WhatsApp"],
  ["KOMUNIKASI", "COMMUNICATION", "COMUNICAÇÃO", "KOMUNIKASAUN"],
  ["Data guru terpadu dengan pengiriman pengumuman WhatsApp", "Unified teacher directory integrated with WhatsApp announcements", "Cadastro docente integrado ao envio de comunicados via WhatsApp", "Dadus profesór integradu ho haruka anúnsiu liuhusi WhatsApp"],
  ["Hubungkan data tenaga pendidik dan wali murid untuk mengirim pengingat SPP serta kabar kegiatan sekolah.", "Connect educators and parents to send tuition reminders and school activity updates.", "Conecte docentes e pais para enviar lembretes de mensalidade e novidades da escola.", "Liga dadus profesór no inan-aman hodi haruka avizu SPP no notísia atividade eskola."],
  ["Data publik", "Public data", "Dados públicos", "Dadus públiku"],
  ["terbit", "published", "publicadas", "publika ona"],
  ["jadwal", "events", "eventos", "oráriu"],
  ["Lembaga Naungan Kami (", "Our Affiliated Schools (", "Nossas Unidades Escolares (", "Ami-nia Unidade Eskola ("],
  ["Unit)", "Units)", "Unidades)", "Unidade)"],
  ["Mari Bergabung Bersama", "Join", "Venha Fazer Parte da", "Mai Hamutuk Ho"],
  ["Penerimaan Peserta Didik Baru ·", "New Student Admissions ·", "Admissão de Novos Alunos ·", "Admisaun Estudante Foun ·"],
  ["LAYANAN ·", "SERVICE ·", "SERVIÇO ·", "SERVISU ·"],
  ["YAYASAN ·", "FOUNDATION ·", "FUNDAÇÃO ·", "FUNDASAUN ·"],
  ["TAMU-QR", "GUEST-QR", "VISITA-QR", "VIZITA-QR"],
  ["PRIVASI", "PRIVACY", "PRIVACIDADE", "PRIVASIDADE"],
  ["OPINI", "OPINION", "OPINIÃO", "OPINIAUN"],
  ["Oleh", "By", "Por", "Husi"],
  ["Target 5 Juz Lulus", "Target: 5-Level Mastery", "Meta: 5 Níveis Concluídos", "Alvu: Nível 5 Kompletu"],
  ["Memimpin tata kelola strategis pendidikan lintas jenjang dan pengembangan mutu yayasan.", "Leading strategic cross-level educational governance and foundation quality development.", "Liderando a governança educacional estratégica e o desenvolvimento da qualidade da fundação.", "Lidera governasaun estratéjika edukasaun no dezenvolvimentu kualidade fundasaun."],
  ["Khusus", "For", "Exclusivo para", "Espesiál ba"],
  ["Staf, Guru, Pimpinan, PPDB, & Orang Tua", "Staff, Teachers, Leaders, Admissions & Parents", "Equipe, Professores, Diretoria, Admissões e Pais", "Funsionáriu, Profesór, Lideransa, Admisaun no Inan-Aman"],
  [". Akun siswa silakan masuk lewat tab", ". Students please sign in via the", ". Alunos devem entrar pela aba", ". Estudante sira bele tama liuhusi aba"],
  [": masuk menggunakan", ": sign in using", ": entre usando", ": tama uza"],
  ["(atau username siswa) dan", "(or student username) and", "(ou usuário do aluno) e", "(ka uzuáriu estudante) no"],
  ["Nama Wali / Kata Sandi", "Guardian Name / Password", "Nome do Responsável / Senha", "Naran Inan-Aman / Senha"],

  ["Sejarah Singkat Yayasan", "Foundation History", "Breve História da Fundação", "Istória Badak Fundasaun"],
  ["Visi & Misi Lembaga", "Vision & Mission", "Visão e Missão da Instituição", "Vizaun no Misaun Instituisaun"],
  ["Fasilitas Pendidikan", "Educational Facilities", "Infraestrutura Educacional", "Fasilidade Edukasaun"],
  ["Yayasan", "Foundation", "Fundação", "Fundasaun"],

  // ==================== PUBLIC SUBPAGES (/lembaga, /spmb, /informasi, /hubungi-kami) ====================
  ["DIREKTORI LEMBAGA", "SCHOOL DIRECTORY", "DIRETÓRIO DE UNIDADES", "DIRETORIU UNIDADE"],
  ["Unit Pendidikan di Bawah Naungan Yayasan", "Educational Units Under the Foundation", "Unidades Educacionais da Fundação", "Unidade Edukasaun iha Fundasaun Okos"],
  ["PROGRAM UNGGULAN", "FEATURED PROGRAMS", "PROGRAMAS EM DESTAQUE", "PROGRAMA PRINSIPÁL"],
  ["Program Akademik & Pembinaan Karakter", "Academic & Character Building Programs", "Programas Acadêmicos e Formação de Valores", "Programa Akadémiku no Formasaun Karáter"],
  ["Alamat belum dikonfigurasi.", "Address not configured yet.", "Endereço ainda não configurado.", "Enderesu seidauk konfigura."],
  ["Alamat belum dikonfigurasi", "Address not configured yet", "Endereço ainda não configurado", "Enderesu seidauk konfigura"],
  ["Belum diatur", "Not set", "Não definido", "Seidauk konfigura"],
  ["Belum tersedia", "Not available yet", "Ainda não disponível", "Seidauk iha"],
  ["SPMB / PPDB ONLINE", "ONLINE ADMISSIONS", "ADMISSÕES ONLINE (PPDB)", "ADMISAUN ONLINE (PPDB)"],
  ["Sistem Penerimaan Murid Baru Terpadu", "Integrated New Student Admissions", "Sistema Integrado de Admissão de Alunos", "Sistema Admisaun Estudante Foun Integradu"],
  ["Masuk Portal Calon Siswa", "Open Applicant Portal", "Entrar no Portal do Candidato", "Tama Portál Kandidatu"],
  ["Login / Daftar via Portal", "Sign In / Apply via Portal", "Entrar / Inscrever via Portal", "Tama / Rejista liuhusi Portál"],
  ["PUSAT INFORMASI & AGENDA", "INFORMATION & SCHEDULE HUB", "CENTRAL DE INFORMAÇÕES E AGENDA", "SENTRU INFORMASAUN NO AJENDA"],
  ["MADING KARYA SISWA", "STUDENT CREATIVE WALL", "MURAL DE TRABALHOS", "MURÁL OBRA ESTUDANTE"],
  ["Karya Literasi & Prestasi Terkurasi", "Curated Student Literacy & Achievements", "Obras Literárias e Conquistas Selecionadas", "Obra Literasia no Prestasaun Hili ona"],
  ["Belum ada pengumuman atau berita yang dipublikasikan.", "No announcements or news published yet.", "Nenhum comunicado ou notícia publicada ainda.", "Seidauk iha anúnsiu ka notísia ne'ebé publika."],
  ["KONTAK SEKRETARIAT", "OFFICE CONTACT", "CONTATO DA SECRETARIA", "KONTAKTU SEKRETARIADU"],
  ["Alamat Sekretariat", "Office Address", "Endereço da Secretaria", "Enderesu Sekretariadu"],
  ["Telepon / WhatsApp", "Phone / WhatsApp", "Telefone / WhatsApp", "Telefone / WhatsApp"],
  ["Email Resmi", "Official Email", "E-mail Oficial", "Email Ofisiál"],

  // ==================== LOGIN PAGE (/login) ====================
  ["Kembali ke Beranda", "Back to Home", "Voltar ao Início", "Fila ba Pájina Prinsipál"],
  ["Gunakan akun pimpinan yayasan, kepala sekolah, guru, siswa, atau orang tua yang terdaftar.", "Sign in with your registered foundation, principal, teacher, student, or parent account.", "Use sua conta registrada de diretoria, diretor, professor, aluno ou responsável.", "Uza ita-nia konta rejistadu hanesan lideransa, diretor, profesór, estudante, ka inan-aman."],
  ["Staff & Umum", "Staff & General", "Equipe e Geral", "Funsionáriu no Jerál"],
  ["Portal Siswa (NIS)", "Student Portal (NIS)", "Portal do Aluno (NIS)", "Portál Estudante (NIS)"],
  ["Username atau Email", "Username or Email", "Usuário ou E-mail", "Naran Uzuáriu ka Email"],
  ["NIS atau Username Siswa", "Student ID (NIS) or Username", "NIS ou Usuário do Aluno", "NIS ka Naran Uzuáriu Estudante"],
  ["Kata Sandi", "Password", "Senha", "Liafuan-xave (Senha)"],
  ["Nama Orang Tua / Wali atau Kata Sandi", "Parent / Guardian Name or Password", "Nome do Responsável ou Senha", "Naran Inan-Aman ka Liafuan-xave"],
  ["Masuk ke Portal", "Sign In to Portal", "Entrar no Portal", "Tama ba Portál"],
  ["Masuk Portal Siswa", "Sign In to Student Portal", "Entrar no Portal do Aluno", "Tama Portál Estudante"],
  ["Memverifikasi...", "Verifying...", "Verificando...", "Verifika hela..."],
  ["Contoh: superadmin atau nama@sekolah.sch.id", "Example: superadmin or name@school.edu", "Exemplo: superadmin ou nome@escola.edu", "Ezemplu: superadmin ka naran@eskola.edu"],
  ["Contoh: 20260101 atau siswa.sma1", "Example: 20260101 or student.hs1", "Exemplo: 20260101 ou aluno.em1", "Ezemplu: 20260101 ka estudante.1"],
  ["Masukkan kata sandi akun", "Enter your account password", "Digite a senha da sua conta", "Hatama ita-nia senha konta"],
  ["Masukkan nama wali sesuai Buku Induk atau sandi", "Enter guardian name on record or password", "Digite o nome do responsável cadastrado ou a senha", "Hatama naran inan-aman tuir rejistu ka senha"],
  ["Akun Uji Coba", "Demo Accounts", "Contas de Teste", "Konta Teste"],
  ["Klik untuk isi", "Click to fill", "Clique para preencher", "Klika hodi preenxe"],
];

function slugifyBuiltinKey(text: string): string {
  return (
    "builtin." +
    text
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 64)
  );
}

/**
 * Built-in dictionary in TranslationDict shape so it merges cleanly under DB overrides.
 */
export const BUILTIN_TRANSLATION_DICT: TranslationDict = (() => {
  const dict: TranslationDict = {};
  for (const [id, en, pt, tet] of BUILTIN_LABELS) {
    dict[slugifyBuiltinKey(id)] = { id, en, pt, tet };
  }
  return dict;
})();

const BUILTIN_BY_LABEL: Map<string, TranslationEntry> = (() => {
  const map = new Map<string, TranslationEntry>();
  for (const [id, en, pt, tet] of BUILTIN_LABELS) {
    const key = id.trim().toLowerCase();
    if (!map.has(key)) {
      map.set(key, { id, en, pt, tet });
    }
  }
  return map;
})();

// ==================== DYNAMIC PHRASE / DATE TRANSLATOR ====================

const DAYS_ID: Record<string, { en: string; pt: string; tet: string }> = {
  senin: { en: "Monday", pt: "Segunda-feira", tet: "Segunda" },
  selasa: { en: "Tuesday", pt: "Terça-feira", tet: "Tersa" },
  rabu: { en: "Wednesday", pt: "Quarta-feira", tet: "Kuarta" },
  kamis: { en: "Thursday", pt: "Quinta-feira", tet: "Kinta" },
  jumat: { en: "Friday", pt: "Sexta-feira", tet: "Sesta" },
  sabtu: { en: "Saturday", pt: "Sábado", tet: "Sábadu" },
  minggu: { en: "Sunday", pt: "Domingo", tet: "Domingu" },
};

const MONTHS_ID: Record<string, { en: string; pt: string; tet: string }> = {
  januari: { en: "January", pt: "Janeiro", tet: "Janeiru" },
  februari: { en: "February", pt: "Fevereiro", tet: "Fevereiru" },
  maret: { en: "March", pt: "Março", tet: "Marsu" },
  april: { en: "April", pt: "Abril", tet: "Abríl" },
  mei: { en: "May", pt: "Maio", tet: "Maiu" },
  juni: { en: "June", pt: "Junho", tet: "Juñu" },
  juli: { en: "July", pt: "Julho", tet: "Jullu" },
  agustus: { en: "August", pt: "Agosto", tet: "Agostu" },
  september: { en: "September", pt: "Setembro", tet: "Setembru" },
  oktober: { en: "October", pt: "Outubro", tet: "Outubru" },
  november: { en: "November", pt: "Novembro", tet: "Novembru" },
  desember: { en: "December", pt: "Dezembro", tet: "Dezembru" },
};

const GREETINGS_ID: Record<string, { en: string; pt: string; tet: string }> = {
  "selamat pagi": { en: "Good morning", pt: "Bom dia", tet: "Dadeer diak" },
  "selamat siang": { en: "Good afternoon", pt: "Boa tarde", tet: "Loron diak" },
  "selamat sore": { en: "Good afternoon", pt: "Boa tarde", tet: "Lokraik diak" },
  "selamat malam": { en: "Good evening", pt: "Boa noite", tet: "Kalan diak" },
};

/**
 * Translates dynamic/interpolated Indonesian UI strings (greetings, dates, counters, headers)
 * into EN, PT, or TET. Returns null if no rule matched.
 */
export function translateDynamicPhrase(
  text: string,
  locale: LocaleCode,
): string | null {
  if (locale === "id") return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  // 1. Greeting: "Selamat pagi/siang/sore/malam, <Name>"
  const greetMatch = trimmed.match(/^(Selamat (?:pagi|siang|sore|malam)),\s*(.+)$/i);
  if (greetMatch) {
    const g = GREETINGS_ID[greetMatch[1].toLowerCase()];
    if (g) return `${g[locale]}, ${greetMatch[2]}`;
  }

  // 2. Full Indonesian date: "Jumat, 11 Desember 2026"
  const fullDateMatch = trimmed.match(
    /^(Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu),\s*(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(\d{4})$/i,
  );
  if (fullDateMatch) {
    const day = DAYS_ID[fullDateMatch[1].toLowerCase()];
    const month = MONTHS_ID[fullDateMatch[3].toLowerCase()];
    if (day && month) {
      if (locale === "pt") {
        return `${day.pt}, ${fullDateMatch[2]} de ${month.pt} de ${fullDateMatch[4]}`;
      }
      return `${day[locale]}, ${fullDateMatch[2]} ${month[locale]} ${fullDateMatch[4]}`;
    }
  }

  // 3. Month + Year: "Desember 2026"
  const monthYearMatch = trimmed.match(
    /^(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(\d{4})$/i,
  );
  if (monthYearMatch) {
    const month = MONTHS_ID[monthYearMatch[1].toLowerCase()];
    if (month) return `${month[locale]} ${monthYearMatch[2]}`;
  }

  // 4. "Koleksi SPP: Desember 2026"
  const koleksiMatch = trimmed.match(/^Koleksi SPP:\s*(.+)$/i);
  if (koleksiMatch) {
    const inner = translateDynamicPhrase(koleksiMatch[1], locale) ?? koleksiMatch[1];
    const prefix =
      locale === "en"
        ? "Tuition Collection"
        : locale === "pt"
          ? "Cobrança de Mensalidades"
          : "Kolesaun SPP";
    return `${prefix}: ${inner}`;
  }

  // 5. Dashboard subtitle: "Dashboard Eksekutif Yayasan · Yayasan (Semua Unit) (...)"
  if (trimmed.startsWith("Dashboard Eksekutif Yayasan")) {
    const head =
      locale === "en"
        ? "Foundation Executive Dashboard"
        : locale === "pt"
          ? "Painel Executivo da Fundação"
          : "Painel Ezekutivu Fundasaun";
    const allUnits =
      locale === "en"
        ? "Foundation (All Units)"
        : locale === "pt"
          ? "Fundação (Todas as Unidades)"
          : "Fundasaun (Unidade Hotu)";
    return trimmed
      .replace(/^Dashboard Eksekutif Yayasan/, head)
      .replace("Yayasan (Semua Unit)", allUnits);
  }

  // 6. "L: 2, P: 2"
  const genderMatch = trimmed.match(/^L:\s*(\d+),\s*P:\s*(\d+)$/);
  if (genderMatch) {
    return `M: ${genderMatch[1]}, F: ${genderMatch[2]}`;
  }

  // 7. "0 izin hari ini"
  const izinMatch = trimmed.match(/^(\d+)\s+izin hari ini$/i);
  if (izinMatch) {
    if (locale === "en") return `${izinMatch[1]} leaves today`;
    if (locale === "pt") return `${izinMatch[1]} licenças hoje`;
    return `Lisensa ${izinMatch[1]} ohin`;
  }

  // 8. "Di 5 unit aktif"
  const unitAktifMatch = trimmed.match(/^Di\s+(\d+)\s+unit aktif$/i);
  if (unitAktifMatch) {
    if (locale === "en") return `Across ${unitAktifMatch[1]} active units`;
    if (locale === "pt") return `Em ${unitAktifMatch[1]} unidades ativas`;
    return `Iha unidade ativa ${unitAktifMatch[1]}`;
  }

  // 9. "0/0 tercatat hari ini"
  const tercatatMatch = trimmed.match(/^(\d+\/\d+)\s+tercatat hari ini$/i);
  if (tercatatMatch) {
    if (locale === "en") return `${tercatatMatch[1]} recorded today`;
    if (locale === "pt") return `${tercatatMatch[1]} registrados hoje`;
    return `${tercatatMatch[1]} rejista ohin`;
  }

  // 10. "2 siswa belum lunas"
  const unpaidMatch = trimmed.match(/^(\d+)\s+siswa belum lunas$/i);
  if (unpaidMatch) {
    if (locale === "en") return `${unpaidMatch[1]} unpaid students`;
    if (locale === "pt") return `${unpaidMatch[1]} alunos em aberto`;
    return `Estudante ${unpaidMatch[1]} seidauk selu`;
  }

  // 11. "Rata-rata 0%"
  const avgMatch = trimmed.match(/^Rata-rata\s+(\d+%)$/i);
  if (avgMatch) {
    if (locale === "en") return `Average ${avgMatch[1]}`;
    return `Média ${avgMatch[1]}`;
  }

  // 11b. "0 Rombel"
  const rombelCountMatch = trimmed.match(/^(\d+)\s+Rombel$/i);
  if (rombelCountMatch) {
    if (locale === "en") return `${rombelCountMatch[1]} Classes`;
    if (locale === "pt") return `${rombelCountMatch[1]} Turmas`;
    return `${rombelCountMatch[1]} Klase`;
  }

  // 12. "Rombel unit, demografi, dan status modul (F0, ...)"
  if (trimmed.startsWith("Rombel unit, demografi, dan status modul")) {
    const rest = trimmed.slice("Rombel unit, demografi, dan status modul".length);
    if (locale === "en") return `Unit classes, demographics, and module status${rest}`;
    if (locale === "pt") return `Turmas, demografia e status dos módulos${rest}`;
    return `Klase unidade, demografia, no estadu módulu${rest}`;
  }

  // 13. Short date "18 November 2026"
  const shortDateMatch = trimmed.match(
    /^(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(\d{4})$/i,
  );
  if (shortDateMatch) {
    const month = MONTHS_ID[shortDateMatch[2].toLowerCase()];
    if (month) {
      if (locale === "pt") return `${shortDateMatch[1]} de ${month.pt} de ${shortDateMatch[3]}`;
      return `${shortDateMatch[1]} ${month[locale]} ${shortDateMatch[3]}`;
    }
  }

  // 14. Short uppercase month tiles on Beranda agenda badges ("MEI", "AGU", "OKT", "DES")
  const MONTH_TILE_MAP: Record<string, { en: string; pt: string; tet: string }> = {
    MEI: { en: "MAY", pt: "MAI", tet: "MAI" },
    AGU: { en: "AUG", pt: "AGO", tet: "AGO" },
    OKT: { en: "OCT", pt: "OUT", tet: "OUT" },
    DES: { en: "DEC", pt: "DEZ", tet: "DEZ" },
  };
  if (MONTH_TILE_MAP[trimmed]) {
    return MONTH_TILE_MAP[trimmed][locale];
  }

  // 15. "Data publik <Name>"
  const dataPublikMatch = trimmed.match(/^Data publik\s+(.+)$/i);
  if (dataPublikMatch) {
    if (locale === "en") return `Public data · ${dataPublikMatch[1]}`;
    if (locale === "pt") return `Dados públicos · ${dataPublikMatch[1]}`;
    return `Dadus públiku · ${dataPublikMatch[1]}`;
  }

  // 16. "Penerimaan Peserta Didik Baru · <Version>"
  const ppdbEyebrowMatch = trimmed.match(/^Penerimaan Peserta Didik Baru\s*·\s*(.+)$/i);
  if (ppdbEyebrowMatch) {
    if (locale === "en") return `New Student Admissions · ${ppdbEyebrowMatch[1]}`;
    if (locale === "pt") return `Admissão de Novos Alunos · ${ppdbEyebrowMatch[1]}`;
    return `Admisaun Estudante Foun · ${ppdbEyebrowMatch[1]}`;
  }

  // 17. "Mari Bergabung Bersama <Name>"
  const joinMatch = trimmed.match(/^Mari Bergabung Bersama\s+(.+)$/i);
  if (joinMatch) {
    if (locale === "en") return `Join ${joinMatch[1]}`;
    if (locale === "pt") return `Venha Fazer Parte da ${joinMatch[1]}`;
    return `Mai Hamutuk Ho ${joinMatch[1]}`;
  }

  // 18. "Lembaga Naungan Kami (5 Unit)"
  const lembagaCountMatch = trimmed.match(/^Lembaga Naungan Kami\s*\((\d+)\s+Unit\)$/i);
  if (lembagaCountMatch) {
    if (locale === "en") return `Our Affiliated Schools (${lembagaCountMatch[1]} Units)`;
    if (locale === "pt") return `Nossas Unidades Escolares (${lembagaCountMatch[1]} Unidades)`;
    return `Ami-nia Unidade Eskola (${lembagaCountMatch[1]} Unidade)`;
  }

  // 19. "<N> Unit", "<N> Siswa", "<N> PTK", "<N> terbit", "<N> jadwal", "Kuota <N>"
  const unitNumMatch = trimmed.match(/^(\d+)\s+Unit$/i);
  if (unitNumMatch) {
    if (locale === "en") return `${unitNumMatch[1]} Units`;
    if (locale === "pt") return `${unitNumMatch[1]} Unidades`;
    return `Unidade ${unitNumMatch[1]}`;
  }
  const siswaNumMatch = trimmed.match(/^(\d+)\s+Siswa$/i);
  if (siswaNumMatch) {
    if (locale === "en") return `${siswaNumMatch[1]} Students`;
    if (locale === "pt") return `${siswaNumMatch[1]} Alunos`;
    return `Estudante ${siswaNumMatch[1]}`;
  }
  const ptkNumMatch = trimmed.match(/^(\d+)\s+PTK$/i);
  if (ptkNumMatch) {
    if (locale === "en") return `${ptkNumMatch[1]} Staff`;
    if (locale === "pt") return `${ptkNumMatch[1]} Equipe`;
    return `Funsionáriu ${ptkNumMatch[1]}`;
  }
  const terbitMatch = trimmed.match(/^(\d+)\s+terbit$/i);
  if (terbitMatch) {
    if (locale === "en") return `${terbitMatch[1]} published`;
    if (locale === "pt") return `${terbitMatch[1]} publicadas`;
    return `${terbitMatch[1]} publika ona`;
  }
  const jadwalMatch = trimmed.match(/^(\d+)\s+jadwal$/i);
  if (jadwalMatch) {
    if (locale === "en") return `${jadwalMatch[1]} events`;
    if (locale === "pt") return `${jadwalMatch[1]} eventos`;
    return `Oráriu ${jadwalMatch[1]}`;
  }
  const kuotaMatch = trimmed.match(/^Kuota\s+(\d+)$/i);
  if (kuotaMatch) {
    if (locale === "en") return `Quota ${kuotaMatch[1]}`;
    if (locale === "pt") return `Vagas ${kuotaMatch[1]}`;
    return `Kuota ${kuotaMatch[1]}`;
  }
  const kelasLabelMatch = trimmed.match(/^Kelas\s+(.+)$/i);
  if (kelasLabelMatch) {
    if (locale === "en") return `Class ${kelasLabelMatch[1]}`;
    if (locale === "pt") return `Turma ${kelasLabelMatch[1]}`;
    return `Klase ${kelasLabelMatch[1]}`;
  }

  // 20. "LAYANAN · <Tag>" & "YAYASAN · <N> UNIT"
  const layananMatch = trimmed.match(/^LAYANAN\s*·\s*(.+)$/i);
  if (layananMatch) {
    const tagHit = BUILTIN_BY_LABEL.get(layananMatch[1].trim().toLowerCase());
    const innerTag = tagHit ? tagHit[locale] : layananMatch[1];
    if (locale === "en") return `SERVICE · ${innerTag}`;
    if (locale === "pt") return `SERVIÇO · ${innerTag}`;
    return `SERVISU · ${innerTag}`;
  }
  const yayasanUnitMatch = trimmed.match(/^YAYASAN\s*·\s*(\d+)\s+UNIT$/i);
  if (yayasanUnitMatch) {
    if (locale === "en") return `FOUNDATION · ${yayasanUnitMatch[1]} UNITS`;
    if (locale === "pt") return `FUNDAÇÃO · ${yayasanUnitMatch[1]} UNIDADES`;
    return `FUNDASAUN · UNIDADE ${yayasanUnitMatch[1]}`;
  }

  // 21. "Agenda · <Scope>" / "Libur Akademik · <Scope>"
  const agendaScopeMatch = trimmed.match(/^(Agenda|Libur Akademik)\s*·\s*(.+)$/i);
  if (agendaScopeMatch) {
    const isHoliday = agendaScopeMatch[1].toLowerCase().includes("libur");
    const kindLabel = isHoliday
      ? locale === "en"
        ? "Academic Holiday"
        : locale === "pt"
          ? "Feriado Escolar"
          : "Feriadu Akadémiku"
      : locale === "en"
        ? "Event"
        : locale === "pt"
          ? "Agenda"
          : "Ajenda";
    const scopeHit = BUILTIN_BY_LABEL.get(agendaScopeMatch[2].trim().toLowerCase());
    const scopeText = scopeHit ? scopeHit[locale] : agendaScopeMatch[2];
    return `${kindLabel} · ${scopeText}`;
  }

  // 22. Public page headings: "Masuk <Name>", "Hubungi <Name>", "Berita, Agenda & Pengumuman <Name>"
  const masukMatch = trimmed.match(/^Masuk\s+(.+)$/);
  if (masukMatch && !masukMatch[1].toLowerCase().startsWith("portal")) {
    if (locale === "en") return `Sign In to ${masukMatch[1]}`;
    if (locale === "pt") return `Entrar em ${masukMatch[1]}`;
    return `Tama ba ${masukMatch[1]}`;
  }
  const hubungiMatch = trimmed.match(/^Hubungi\s+(.+)$/);
  if (hubungiMatch && hubungiMatch[1].toLowerCase() !== "kami") {
    if (locale === "en") return `Contact ${hubungiMatch[1]}`;
    if (locale === "pt") return `Contatar ${hubungiMatch[1]}`;
    return `Kontaktu ${hubungiMatch[1]}`;
  }
  const infoHeadingMatch = trimmed.match(/^Berita, Agenda & Pengumuman\s+(.+)$/i);
  if (infoHeadingMatch) {
    if (locale === "en") return `News, Events & Announcements · ${infoHeadingMatch[1]}`;
    if (locale === "pt") return `Notícias, Agenda e Comunicados · ${infoHeadingMatch[1]}`;
    return `Notísia, Ajenda no Anúnsiu · ${infoHeadingMatch[1]}`;
  }

  // 23. Public subpage sentences with dynamic counts/names
  const spmbDescMatch = trimmed.match(
    /^Pendaftaran online lintas jenjang untuk\s+(\d+)\s+unit pendidikan di bawah\s+(.+)\.?$/i,
  );
  if (spmbDescMatch) {
    if (locale === "en") {
      return `Online multi-level admission across ${spmbDescMatch[1]} educational units under ${spmbDescMatch[2]}.`;
    }
    if (locale === "pt") {
      return `Inscrição online multinível para ${spmbDescMatch[1]} unidades educacionais da ${spmbDescMatch[2]}.`;
    }
    return `Inskrisaun online ba unidade edukasaun ${spmbDescMatch[1]} iha ${spmbDescMatch[2]} okos.`;
  }
  const lembagaDescMatch = trimmed.match(
    /^Daftar jenjang sekolah formal dan non-formal yang terhubung secara terpusat di dalam sistem\s+(.+)\.?$/i,
  );
  if (lembagaDescMatch) {
    if (locale === "en") {
      return `Directory of formal and non-formal school levels centrally connected within ${lembagaDescMatch[1]}.`;
    }
    if (locale === "pt") {
      return `Lista de unidades escolares conectadas de forma centralizada no sistema ${lembagaDescMatch[1]}.`;
    }
    return `Lista nível eskola hotu ne'ebé liga hamutuk iha sistema ${lembagaDescMatch[1]}.`;
  }

  // 24. Academic year tag "TA 2026/2027" & school principal role "Kepala SMA Negeri 1"
  const taMatch = trimmed.match(/^TA\s+(\d{4}\/\d{4})$/i);
  if (taMatch) {
    if (locale === "en") return `AY ${taMatch[1]}`;
    if (locale === "pt") return `Ano Letivo ${taMatch[1]}`;
    return `Tinan ${taMatch[1]}`;
  }
  const kepalaMatch = trimmed.match(/^Kepala\s+(.+)$/);
  if (kepalaMatch && kepalaMatch[1].toLowerCase() !== "sekolah") {
    if (locale === "en") return `Principal of ${kepalaMatch[1]}`;
    if (locale === "pt") return `Diretor(a) · ${kepalaMatch[1]}`;
    return `Diretor ${kepalaMatch[1]}`;
  }

  return null;
}

/**
 * Resolves a label against DB custom overrides first, then built-in dictionary,
 * then dynamic phrase rules.
 */
export function resolveGlobalLabelTranslation(
  sourceText: string,
  locale: LocaleCode,
  dbByLabel: ReadonlyMap<string, string>,
): string | null {
  if (locale === "id") return null;
  const collapsed = sourceText.trim().replace(/\s+/g, " ");
  const norm = collapsed.toLowerCase();
  if (!norm) return null;

  // 1. User's custom DB translations have highest priority
  const customHit = dbByLabel.get(norm);
  if (customHit) return customHit;

  // 2. Built-in 4-language dictionary
  const builtinHit = BUILTIN_BY_LABEL.get(norm);
  if (builtinHit) {
    const val = builtinHit[locale];
    if (val && val !== builtinHit.id) return val;
  }

  // 3. Dynamic phrase translator (greetings, dates, counters, public headers)
  return translateDynamicPhrase(collapsed, locale);
}
