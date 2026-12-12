import React from 'react';
import { Settings, CheckSquare, Star, DollarSign, Award, Clock, ClipboardList, Users, TrendingUp, BookOpen, Upload, FileText, PlusCircle, User, LogIn, LogOut } from 'lucide-react';

// Cabeçalho e navegação — extraído do App.jsx (etapa 3 da divisão), sem mudar comportamento:
// recebe por props os dados/handlers que antes eram variáveis do componente App.
export default function Cabecalho({ setAbaAtiva, abaAtiva, souAdmin, souAluno, souIgreja, usuario, fazerLogout }) {
  return (
    <>
      <header className="bg-emerald-800 text-white shadow-md print:hidden">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row justify-between items-center gap-2">
          <div className="flex items-center gap-3">
            <img src="/logo-acordes-de-davi.svg" alt="Logo Acordes de Davi" className="w-12 h-12 shrink-0 print:hidden" />
            <div>
              <h1 className="text-xl font-bold">Projeto Acordes de Davi</h1>
              <p className="text-xs text-emerald-200">Gestão, Frequência, Pagamentos e Certificados</p>
            </div>
          </div>
          <nav className="flex items-center gap-2 flex-wrap">
            <button 
              onClick={() => setAbaAtiva('painel')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'painel' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
            >
              Visão Geral
            </button>

            {souAdmin && (
              <>
                <button
                  onClick={() => setAbaAtiva('gerenciar')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'gerenciar' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Settings className="w-4 h-4" /> Gestão
                </button>
                <button
                  onClick={() => setAbaAtiva('pauta')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'pauta' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <CheckSquare className="w-4 h-4" /> Chamada
                </button>
                <button
                  onClick={() => setAbaAtiva('avaliacoes')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'avaliacoes' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Star className="w-4 h-4" /> Avaliações
                </button>
                <button
                  onClick={() => setAbaAtiva('pagamentos')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'pagamentos' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <DollarSign className="w-4 h-4" /> Pagamentos
                </button>
                <button
                  onClick={() => setAbaAtiva('certificados')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'certificados' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Award className="w-4 h-4" /> Certificados
                </button>
                <button
                  onClick={() => setAbaAtiva('horarios')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'horarios' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Clock className="w-4 h-4" /> Horários
                </button>
                <button
                  onClick={() => setAbaAtiva('vagas')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'vagas' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <ClipboardList className="w-4 h-4" /> Vagas
                </button>
                <button
                  onClick={() => setAbaAtiva('banda')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'banda' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Users className="w-4 h-4" /> Banda
                </button>
                <button
                  onClick={() => setAbaAtiva('financeiro')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'financeiro' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <TrendingUp className="w-4 h-4" /> Financeiro
                </button>
                <button
                  onClick={() => setAbaAtiva('igrejas')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'igrejas' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <BookOpen className="w-4 h-4" /> Igrejas
                </button>
                <button
                  onClick={() => setAbaAtiva('materiais')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'materiais' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Upload className="w-4 h-4" /> Materiais
                </button>
                <button
                  onClick={() => setAbaAtiva('configuracoes')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'configuracoes' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <Settings className="w-4 h-4" /> Configurações
                </button>
                <button
                  onClick={() => setAbaAtiva('relatorios')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'relatorios' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <FileText className="w-4 h-4" /> Relatórios
                </button>
              </>
            )}

            <button
              onClick={() => setAbaAtiva('novo')}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'novo' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
            >
              <PlusCircle className="w-4 h-4" /> Novo Cadastro
            </button>

            {souAluno && (
              <button
                onClick={() => setAbaAtiva('portal')}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'portal' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
              >
                <User className="w-4 h-4" /> Meu Portal
              </button>
            )}

            {souIgreja && (
              <button
                onClick={() => setAbaAtiva('portalIgreja')}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'portalIgreja' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
              >
                <BookOpen className="w-4 h-4" /> Portal da Igreja
              </button>
            )}

            {!souAluno && !souAdmin && !souIgreja && (
              <>
                <button
                  onClick={() => setAbaAtiva('loginAluno')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'loginAluno' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <LogIn className="w-4 h-4" /> Portal do Aluno
                </button>
                <button
                  onClick={() => setAbaAtiva('loginIgreja')}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition ${abaAtiva === 'loginIgreja' ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-700'}`}
                >
                  <LogIn className="w-4 h-4" /> Portal da Igreja
                </button>
              </>
            )}

            {usuario && !usuario.isAnonymous ? (
              <button
                onClick={fazerLogout}
                className="flex items-center gap-1 bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition ml-2"
              >
                <LogOut className="w-4 h-4" /> Sair
              </button>
            ) : (
              <button
                onClick={() => setAbaAtiva('login')}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition ml-2 opacity-70 hover:opacity-100 ${abaAtiva === 'login' ? 'bg-emerald-900 text-white' : 'bg-emerald-700 hover:bg-emerald-600'}`}
                title="Acesso restrito à coordenação"
              >
                <LogIn className="w-3.5 h-3.5" /> Admin
              </button>
            )}
          </nav>
        </div>
      </header>
    </>
  );
}
