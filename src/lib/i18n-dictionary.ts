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
    map.set(id.trim().toLowerCase(), { id, en, pt, tet });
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
  const norm = sourceText.trim().toLowerCase();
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

  // 3. Dynamic phrase translator (greetings, dates, counters)
  return translateDynamicPhrase(sourceText, locale);
}
