// =========================================================================
// GOOGLE APPS SCRIPT (Code.gs) - MOTOR SALEAD DATABASE NO GOOGLE DRIVE + SHEETS v4.3
// Arquitetura Speed-Engine + Inbox Lock-Free + Mídia + Rotação 50k + SLA Automático
// =========================================================================
// Guia Rápido de Atualização / Publicação no Google Apps Script:
// 1. Abra script.google.com e abra seu projeto atual do SALEAD.
// 2. Substitua TODO o conteúdo de Código.gs pelo código abaixo.
// 3. Clique no ícone de Disquete (Salvar).
// 4. Clique em "Implantar" (Deploy) > "Gerenciar implantações" (ou "Nova Implantação").
// 5. No lápis (Editar) > Versão: selecione "Nova versão" > Quem pode acessar: "Qualquer pessoa" > "Implantar".
//    (Ou crie uma Nova Implantação tipo "App da Web" com acesso "Qualquer pessoa" e cole a URL /exec no sistema).
//
// O QUE HÁ DE NOVO NA VERSÃO 4.3:
// ⚡ Ações rápidas incrementais: UPDATE_LEAD_STAGE, SAVE_USER, DELETE_USER, SAVE_AUTOMATION, DELETE_AUTOMATION.
// 🗂️ 5 novas abas dedicadas + recuperação no FORCE_READ_SHEETS: Regras_Handoff, Workflows_Etapas, Logs_Automacao, Config_Empresa, Integracoes_Externas.
// 🤖 Trigger de SLA no servidor (15 min): cria tarefas e logs de leads parados mesmo com o notebook desligado.
// 🔐 Persistência de Integrações Externas (chaves/webhooks) em Drive + Sheets.
// =========================================================================

export const SALEAD_GOOGLE_APPS_SCRIPT_CODE = `// =========================================================================
// MOTOR UNIVERSAL SALEAD v4.3: INBOX + MIDIA + ROTACAO 50K + SLA SERVER-SIDE
// =========================================================================

const ROOT_FOLDER_NAME = "SALEAD";
const DATA_FOLDER_NAME = "AppDatabase_Data";
const BACKUP_FOLDER_NAME = "Backups";
const MEDIA_FOLDER_NAME = "Midia";
const ARCHIVE_FOLDER_NAME = "Arquivo_Historico";
const INBOX_FOLDER_NAME = "Inbox";
const INBOX_DONE_FOLDER_NAME = "Processados";
const INBOX_ERROR_FOLDER_NAME = "Erros";
const SPREADSHEET_BASE_NAME = "APP_DATABASE_SHEETS";
const DEFAULT_SPREADSHEET_ID = "";
const ROOT_FILE_NAME = "database_root.json";
const LP_INDEX_FILE_NAME = "lp_index.json";

// Cache em Chunks (seguro contra limite de 100KB do CacheService) & Cache Individual de LP/Pesquisa
const CACHE_META_KEY = "SALEAD_DB_META_V3";
const CACHE_CHUNK_PREFIX = "SALEAD_DB_C_V3_";
const LP_CACHE_PREFIX = "SALEAD_LP_V3_";
const SURVEY_CACHE_PREFIX = "SALEAD_SRV_V3_";
const LP_INDEX_CACHE_KEY = "SALEAD_LP_INDEX_V3";
const INBOX_IDEMP_PREFIX = "SALEAD_IDEMP_V4_";
const INBOX_MAX_BATCH = 100;
const ARCHIVE_ROW_THRESHOLD = 50000;
const CHUNK_CHAR_SIZE = 65000;
const MAX_CHUNKS = 45;
const CACHE_TTL_SECONDS = 1800; // 30 minutos para DB completo
const LP_CACHE_TTL_SECONDS = 21600; // 6 horas (máximo permitido pelo CacheService) para LPs/Pesquisas

// =========================================================================
// DO GET (LEITURA ULTRA-RÁPIDA CACHE-FIRST ANTES DE ACESSAR DRIVE/SHEETS)
// =========================================================================
function doGet(e) {
  try {
    var params = e ? (e.parameter || {}) : {};
    var action = String(params.action || "get");

    // 0. Validação de Token de Segurança (se configurado nas Propriedades do Script)
    var auth = validateSecurityToken(e, null);
    if (!auth.valid) {
      return jsonResponse({
        status: "unauthorized",
        statusCode: 401,
        message: auth.error
      }, 401);
    }

    // 0.1 FAST-PATH ABSOLUTO (CACHE SERVICE ANTES DE TOCAR NO DRIVEAPP OU SHEETS)
    if (action === "GET_PUBLIC_LP" || action === "GET_LP_BY_SLUG") {
      var fastQueryKey = String(params.id || params.lpId || params.slug || params.token || params.title || "").trim();
      var fastNoCache = (params.nocache === "true" || params.nocache === "1");
      var fastSheets = (params.source === "sheets");
      if (!fastNoCache && !fastSheets && fastQueryKey) {
        var fastLpPayload = getLpFromCache(fastQueryKey);
        if (fastLpPayload && fastLpPayload.landingPage) {
          return jsonResponse({
            status: "success",
            source: "lp_cache",
            landingPage: fastLpPayload.landingPage,
            lp: fastLpPayload.landingPage,
            page: fastLpPayload.landingPage,
            survey: fastLpPayload.survey || null,
            company: fastLpPayload.company || null
          });
        }
      }
    }

    if (action === "GET_PUBLIC_SURVEY") {
      var fastSurveyKey = String(params.id || params.surveyId || params.slug || params.title || "").trim();
      var fastNoCacheSrv = (params.nocache === "true" || params.nocache === "1");
      if (!fastNoCacheSrv && fastSurveyKey) {
        var fastSrvPayload = getSurveyFromCache(fastSurveyKey);
        if (fastSrvPayload && fastSrvPayload.survey) {
          return jsonResponse({
            status: "success",
            source: "survey_cache",
            survey: fastSrvPayload.survey,
            company: fastSrvPayload.company || null
          });
        }
      }
    }

    if (action === "get" && params.nocache !== "true" && params.nocache !== "1") {
      var fastDbStr = getFromChunkedCache();
      if (fastDbStr) {
        return ContentService.createTextOutput(fastDbStr)
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    var folders = getSaleadFolders();
    var folder = folders.data;

    // 0.9 STATUS DA FILA INBOX (RÁPIDO, SEM LOCK)
    if (action === "INBOX_STATUS") {
      return jsonResponse(getInboxQueueStatus(folders));
    }

    // 1. PING / TESTE DE CONEXÃO & INSPEÇÃO DE DADOS EXISTENTES
    if (action === "ping" || action === "test" || action === "CHECK_DRIVE_STATE") {
      var ss = getOrCreateSpreadsheet(folder);
      setupDailyBackupTrigger();

      var exportUrl = "https://docs.google.com/spreadsheets/d/" + ss.getId() + "/export?format=xlsx";
      var scriptSecret = PropertiesService.getScriptProperties().getProperty("API_SECRET") || "";
      var driveState = inspectDriveDataState(folder, ss);
      var inboxInfo = getInboxQueueStatus(folders);

      return jsonResponse({
        status: "success",
        statusCode: 200,
        hasDatabase: true,
        hasExistingData: driveState.hasExistingData,
        dataSummary: driveState.dataSummary,
        securedWithToken: Boolean(scriptSecret),
        rootFolder: ROOT_FOLDER_NAME,
        folder: ROOT_FOLDER_NAME + "/" + DATA_FOLDER_NAME,
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        spreadsheetId: ss.getId(),
        exportXlsxUrl: exportUrl,
        cacheEnabled: true,
        chunkedCacheEnabled: true,
        lockEnabled: true,
        inboxEnabled: true,
        inboxStatus: inboxInfo,
        version: "4.0-InboxBatchEngine",
        timestamp: new Date().getTime(),
        message: driveState.hasExistingData
          ? ("Conexão ativa! Encontrados " + driveState.dataSummary.totalRecords + " registros na planilha/Drive (" + ss.getName() + ").")
          : ("Conexão ativa! Planilha limpa e pronta para início zerado (" + ss.getName() + " em " + ROOT_FOLDER_NAME + "/" + DATA_FOLDER_NAME + ").")
      });
    }

    // 2. LISTAR ARQUIVOS E CHECKPOINTS
    if (action === "list_files") {
      var files = folder.getFiles();
      var list = [];
      while (files.hasNext()) {
        var file = files.next();
        var fileName = file.getName();
        list.push({
          id: file.getId(),
          name: fileName,
          isRoot: fileName === ROOT_FILE_NAME,
          size: file.getSize(),
          lastUpdated: file.getLastUpdated().getTime(),
          url: file.getUrl()
        });
      }
      list.sort(function(a, b) { return b.lastUpdated - a.lastUpdated; });
      return jsonResponse({ status: "success", files: list });
    }

    // 3. BUSCAR ARQUIVO ESPECÍFICO
    if (action === "get_file") {
      var targetFileName = params.fileName || ROOT_FILE_NAME;
      var targetFiles = folder.getFilesByName(targetFileName);
      if (targetFiles.hasNext()) {
        var tFile = targetFiles.next();
        return ContentService.createTextOutput(tFile.getBlob().getDataAsString("UTF-8"))
          .setMimeType(ContentService.MimeType.JSON);
      }
      return jsonResponse({ status: "error", statusCode: 404, message: "Arquivo não encontrado: " + targetFileName }, 404);
    }

    // 4. REGISTRAR VISITA VIA GET (COM LOCK CURTO)
    if (action === "RECORD_LP_VISIT" || action === "INCREMENT_LP_VISIT" || action === "lp_visit") {
      var getLpId = params.lpId || params.id || params.pageId || params.slug || "";
      var getLpTitle = params.landingPageTitle || params.pageTitle || params.title || "";
      var visitRes = handleRecordLpVisit(folder, getLpId, getLpTitle);
      return jsonResponse({
        status: "success",
        visits: visitRes.visits,
        conv: visitRes.conv,
        message: "Visita computada com sucesso no Sheets e Drive!"
      });
    }

    // 5. CONSULTA PÚBLICA DIRETA DE LANDING PAGE (CACHE -> ÍNDICE O(1) DRIVE -> DB -> SHEETS)
    if (action === "GET_PUBLIC_LP" || action === "GET_LP_BY_SLUG") {
      var queryKey = String(params.id || params.lpId || params.slug || params.token || params.title || "").trim();
      var forceNoCacheLp = (params.nocache === "true" || params.nocache === "1");
      var forceSheetsDirect = (params.source === "sheets");

      // Tenta primeiro leitura O(1) via arquivo individual no Drive usando índice por slug (zero abertura de planilha!)
      var foundFromDriveFile = (!forceSheetsDirect && queryKey) ? readLpFileFromDrive(folder, queryKey, "") : null;
      var dbPublic = null;
      var foundFromDb = null;

      if (!foundFromDriveFile || forceSheetsDirect || (foundFromDriveFile.surveyId && !getSurveyFromCache(foundFromDriveFile.surveyId))) {
        dbPublic = readDatabaseRootObject(folder, forceNoCacheLp);
        foundFromDb = findLandingPageInDb(dbPublic, queryKey);
        if (!foundFromDriveFile && foundFromDb && foundFromDb.id) {
          foundFromDriveFile = readLpFileFromDrive(folder, queryKey, foundFromDb.id);
        }
      }

      var foundFromSheet = null;
      if (
        forceSheetsDirect ||
        (!foundFromDb && !foundFromDriveFile) ||
        (!foundFromDriveFile && foundFromDb && (!foundFromDb.hero || (!foundFromDb.hero.model && !foundFromDb.heroModel)))
      ) {
        var ssPublic = getOrCreateSpreadsheet(folder);
        var sheetLps = readLandingPagesFromSheet(ssPublic);
        foundFromSheet = findLandingPageInList(sheetLps, queryKey);
      }

      var foundLp = mergeSingleLandingPageCandidate(foundFromDriveFile, mergeSingleLandingPageCandidate(foundFromSheet, foundFromDb));

      if (!foundLp) {
        return jsonResponse({
          status: "error",
          statusCode: 404,
          message: "Landing Page não encontrada no Google Sheets ou Drive: " + queryKey
        }, 404);
      }

      var linkedSurvey = null;
      if (foundLp.surveyId) {
        var cachedSrv = getSurveyFromCache(foundLp.surveyId);
        if (cachedSrv && cachedSrv.survey) {
          linkedSurvey = cachedSrv.survey;
        } else {
          if (!dbPublic) dbPublic = readDatabaseRootObject(folder, false);
          if (dbPublic && Array.isArray(dbPublic.surveys)) {
            linkedSurvey = findSurveyInDb(dbPublic, foundLp.surveyId);
          }
        }
      }

      var publicCompany = (dbPublic && dbPublic.company) || null;
      putLpToCache(queryKey, foundLp, linkedSurvey, publicCompany);
      if (linkedSurvey) {
        putSurveyToCache(foundLp.surveyId, linkedSurvey, publicCompany);
      }

      return jsonResponse({
        status: "success",
        source: foundFromDriveFile ? "drive_lp_file" : (foundFromSheet ? "sheets" : "drive_json"),
        landingPage: foundLp,
        lp: foundLp,
        page: foundLp,
        survey: linkedSurvey,
        company: publicCompany
      });
    }

    // 6. CONSULTA PÚBLICA RÁPIDA DE PESQUISA / DIAGNÓSTICO
    if (action === "GET_PUBLIC_SURVEY") {
      var surveyQuery = String(params.id || params.surveyId || params.slug || params.title || "").trim();
      var dbSurvey = readDatabaseRootObject(folder, params.nocache === "true" || params.nocache === "1");
      var foundSurvey = findSurveyInDb(dbSurvey, surveyQuery);

      if (!foundSurvey) {
        return jsonResponse({
          status: "error",
          statusCode: 404,
          message: "Pesquisa não encontrada na nuvem: " + surveyQuery
        }, 404);
      }

      putSurveyToCache(surveyQuery, foundSurvey, dbSurvey.company || null);
      return jsonResponse({
        status: "success",
        survey: foundSurvey,
        company: dbSurvey.company || null
      });
    }

    // 6b. LEITURA COMPLETA E AUTORITATIVA DAS ABAS DA PLANILHA VIA GET (REVELA LINHAS OCULTAS E RESPEITA EXCLUSÕES MANUAIS)
    if (action === "FORCE_READ_SHEETS" || action === "RECOVER_FROM_SHEETS" || action === "force_read") {
      var ssGet = getOrCreateSpreadsheet(folder);
      var forcedGet = readDatabaseRootRaw(folder) || {};
      forcedGet = mergeSpreadsheetRecoveryIntoDb(ssGet, forcedGet, { authoritative: true, folder: folder });
      forcedGet.ultimoBackup = new Date().toISOString();
      forcedGet.revision = (Number(forcedGet.revision) || 0) + 1;
      invalidateDatabaseCache();
      var serializedForcedGet = writeDatabaseRootObject(folder, forcedGet);
      putToChunkedCache(serializedForcedGet, CACHE_TTL_SECONDS);
      return jsonResponse({
        status: "success",
        authoritative: true,
        message: "Todas as linhas ocultas/filtros foram liberados e as abas da planilha foram sincronizadas!",
        leadsCount: forcedGet.leads ? forcedGet.leads.length : 0,
        pagesCount: forcedGet.landingPages ? forcedGet.landingPages.length : 0,
        spreadsheetName: ssGet.getName(),
        spreadsheetUrl: ssGet.getUrl(),
        data: forcedGet
      });
    }

    // 7. LEITURA COMPLETA DO BANCO DE DADOS (CACHE EM CHUNKS -> DATABASE_ROOT.JSON FIEL)
    var forceNoCache = (params.nocache === "true" || params.nocache === "1");
    if (!forceNoCache) {
      var cachedJsonStr = getFromChunkedCache();
      if (cachedJsonStr) {
        return ContentService.createTextOutput(cachedJsonStr)
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    var dbData = readDatabaseRootObject(folder, true);
    var serializedData = JSON.stringify(dbData);
    putToChunkedCache(serializedData, CACHE_TTL_SECONDS);

    return ContentService.createTextOutput(serializedData)
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return jsonResponse({ status: "error", statusCode: 500, message: err.toString() }, 500);
  }
}

// =========================================================================
// DO POST (OPERAÇÕES DE ESCRITA ATÔMICAS COM LOCK SERVICE + CACHE REFRESH)
// =========================================================================
function doPost(e) {
  var postData = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
  var payload = {};
  try {
    payload = JSON.parse(postData);
  } catch (eParse) {
    payload = {};
  }

  // 1. Validação de Token de Segurança (API Secret)
  var auth = validateSecurityToken(e, payload);
  if (!auth.valid) {
    return jsonResponse({
      status: "unauthorized",
      statusCode: 401,
      message: auth.error
    }, 401);
  }

  var preAction = String(payload.action || "save");

  // 1.5 ROTAS ULTRA-RÁPIDAS SEM LOCKSERVICE (PADRÃO CAIXA DE ENTRADA / INBOX)
  // Suporta 100-500+ envios simultâneos sem fila e sem erro 429:
  // criar arquivo único no Drive nunca sobrescreve o arquivo de outro usuário!
  if (preAction === "INBOX_STATUS") {
    return jsonResponse(getInboxQueueStatus(getSaleadFolders()));
  }

  if (preAction === "UPLOAD_MEDIA") {
    return handleFastMediaUpload(payload);
  }

  if (preAction === "ARCHIVE_STATUS" || preAction === "GET_ARCHIVE_STATUS") {
    var archFolders = getSaleadFolders();
    var archSs = getOrCreateSpreadsheet(archFolders.data);
    return jsonResponse(getArchiveStatusInfo(archFolders, archSs));
  }

  if (
    preAction === "FAST_INGEST" ||
    preAction === "BOOKING_CREATE" ||
    preAction === "FAST_INGEST_BOOKING" ||
    (preAction === "SAVE_LANDING_PAGE" && payload.fastIngest !== false) ||
    (preAction === "UPSERT_LANDING_PAGE" && payload.fastIngest !== false) ||
    (preAction === "SAVE_LP" && payload.fastIngest !== false) ||
    (preAction === "SUBMIT_LP_LEAD" && payload.fastIngest !== false) ||
    (preAction === "SUBMIT_SURVEY_RESPONSE" && payload.fastIngest !== false)
  ) {
    return handleFastInboxIngest(preAction, payload);
  }

  // 2. Lock Service Universal com Timeout Seguro (30s) apenas para consolidação/admin
  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    hasLock = lock.tryLock(30000);
  } catch (eLock) {
    hasLock = false;
  }

  if (!hasLock) {
    if (
      preAction === "SAVE_LANDING_PAGE" ||
      preAction === "UPSERT_LANDING_PAGE" ||
      preAction === "SAVE_LP" ||
      preAction === "SUBMIT_LP_LEAD" ||
      preAction === "SUBMIT_SURVEY_RESPONSE" ||
      preAction === "BOOKING_CREATE"
    ) {
      return handleFastInboxIngest(preAction, payload);
    }
    return jsonResponse({
      status: "busy",
      statusCode: 429,
      message: "Servidor ocupado processando outra requisição simultânea. Tente novamente em instantes."
    }, 429);
  }

  try {
    var action = String(payload.action || "save");
    var folders = getSaleadFolders();
    var folder = folders.data;
    var spreadsheet = getOrCreateSpreadsheet(folder);

    // 2.1 CONSOLIDAR INBOX AGORA (SOB LOCK)
    if (action === "PROCESS_INBOX_NOW") {
      var batchLimit = Math.min(200, Math.max(10, Number(payload.maxItems) || INBOX_MAX_BATCH));
      var consolidated = consolidateInboxBatchInternal(folders, spreadsheet, batchLimit);
      return jsonResponse(consolidated);
    }

    // 2.2 ATIVAR GATILHO AUTOMÁTICO DO CONSOLIDADOR (1 MINUTO)
    if (action === "SETUP_INBOX_TRIGGER") {
      var trigRes = setupInboxConsolidatorTrigger();
      return jsonResponse({
        status: "success",
        triggerConfigured: trigRes.created || trigRes.alreadyExists,
        alreadyExists: trigRes.alreadyExists,
        message: trigRes.alreadyExists
          ? "Gatilho automático do Inbox já está ativo (executa a cada 1 minuto)."
          : "Gatilho automático do Inbox ativado com sucesso (executa a cada 1 minuto)."
      });
    }

    // 2.3 ROTAÇÃO / ARQUIVAMENTO MANUAL DE ABAS PESADAS (SEPARAÇÃO POR ANO / VOLUME)
    if (action === "ROTATE_HEAVY_SHEETS" || action === "ARCHIVE_HEAVY_SHEETS") {
      var maxRowsReq = Math.max(100, Number(payload.threshold) || ARCHIVE_ROW_THRESHOLD);
      var forceArch = payload.force === true;
      var rotateResult = rotateAllHeavySheets(spreadsheet, folders, forceArch ? 0 : maxRowsReq);
      return jsonResponse(rotateResult);
    }

    // 2.4 ATIVAR GATILHO DE SLA & AUTOMAÇÕES NO SERVIDOR (15 MINUTOS — RODA COM PC DESLIGADO)
    if (action === "SETUP_SLA_AUTOMATION_TRIGGER") {
      var slaTrig = setupSlaAutomationTrigger();
      return jsonResponse({
        status: "success",
        triggerConfigured: slaTrig.created || slaTrig.alreadyExists,
        alreadyExists: slaTrig.alreadyExists,
        message: slaTrig.alreadyExists
          ? "Monitoramento automático de SLA no servidor já está ativo (executa a cada 15 minutos)."
          : "Monitoramento automático de SLA ativado no servidor (executa a cada 15 minutos, mesmo com o notebook desligado)."
      });
    }

    // 2.5 AÇÕES RÁPIDAS INCREMENTAIS (EVITA REESCREVER O BANCO INTEIRO)
    if (action === "UPDATE_LEAD_STAGE") {
      var leadIdUpd = String(payload.leadId || payload.id || "").trim();
      if (!leadIdUpd) return jsonResponse({ status: "error", message: "leadId ausente." }, 400);
      var dbLead = readDatabaseRootRaw(folder) || {};
      if (!Array.isArray(dbLead.leads)) dbLead.leads = [];
      var nowLeadIso = new Date().toISOString();
      var updatedLeadObj = null;
      for (var li = 0; li < dbLead.leads.length; li++) {
        if (String(dbLead.leads[li] && dbLead.leads[li].id) === leadIdUpd) {
          if (payload.stage !== undefined) dbLead.leads[li].stage = String(payload.stage);
          if (payload.pipelineId !== undefined) dbLead.leads[li].pipelineId = String(payload.pipelineId);
          if (payload.owner !== undefined) dbLead.leads[li].owner = String(payload.owner);
          if (payload.score !== undefined) dbLead.leads[li].score = Number(payload.score);
          dbLead.leads[li].dataMovimentacao = payload.dataMovimentacao || nowLeadIso;
          dbLead.leads[li].lastInteraction = payload.lastInteraction || nowLeadIso;
          updatedLeadObj = dbLead.leads[li];
          break;
        }
      }
      if (!updatedLeadObj) return jsonResponse({ status: "error", message: "Lead não encontrado." }, 404);
      dbLead.revision = (Number(dbLead.revision) || 0) + 1;
      dbLead.ultimoBackup = nowLeadIso;
      invalidateDatabaseCache();
      putToChunkedCache(writeDatabaseRootObject(folder, dbLead), CACHE_TTL_SECONDS);
      var shLeadUpd = spreadsheet.getSheetByName("Leads");
      if (shLeadUpd) {
        var lRows = shLeadUpd.getDataRange().getValues();
        for (var lri = 1; lri < lRows.length; lri++) {
          if (String(lRows[lri][0] || "").trim() === leadIdUpd) {
            shLeadUpd.getRange(lri + 1, 7).setValue(updatedLeadObj.stage || "");
            shLeadUpd.getRange(lri + 1, 8).setValue(updatedLeadObj.owner || "");
            shLeadUpd.getRange(lri + 1, 11).setValue(Number(updatedLeadObj.score || 0));
            shLeadUpd.getRange(lri + 1, 14).setValue(updatedLeadObj.lastInteraction || nowLeadIso);
            shLeadUpd.getRange(lri + 1, 15).setValue(updatedLeadObj.pipelineId || "prospection");
            shLeadUpd.getRange(lri + 1, 16).setValue(updatedLeadObj.dataMovimentacao || nowLeadIso);
            break;
          }
        }
      }
      return jsonResponse({ status: "success", lead: updatedLeadObj, revision: dbLead.revision });
    }

    if (action === "SAVE_USER" && payload.user) {
      var uObj = payload.user;
      var dbUsr = readDatabaseRootRaw(folder) || {};
      if (!Array.isArray(dbUsr.users)) dbUsr.users = [];
      var uIdx = -1;
      for (var ui = 0; ui < dbUsr.users.length; ui++) {
        if (String(dbUsr.users[ui].id) === String(uObj.id) || String(dbUsr.users[ui].email || "").toLowerCase() === String(uObj.email || "").toLowerCase()) {
          uIdx = ui; break;
        }
      }
      if (uIdx >= 0) dbUsr.users[uIdx] = Object.assign({}, dbUsr.users[uIdx], uObj);
      else dbUsr.users.push(uObj);
      dbUsr.revision = (Number(dbUsr.revision) || 0) + 1;
      invalidateDatabaseCache();
      putToChunkedCache(writeDatabaseRootObject(folder, dbUsr), CACHE_TTL_SECONDS);
      var shUsr = getOrCreateSheet(spreadsheet, "Usuarios", ["ID", "Nome", "Email", "Cargo / Função", "Status", "Telefone", "Data Cadastro"]);
      writeRowsToSheet(shUsr, dbUsr.users.map(function(u) {
        return [u.id || "", u.name || "", u.email || "", u.role || "", u.status || "Ativo", u.contact || "", u.createdAt || ""];
      }));
      return jsonResponse({ status: "success", user: uObj, usersCount: dbUsr.users.length });
    }

    if (action === "DELETE_USER") {
      var targetUsr = String(payload.userId || payload.id || payload.email || "").trim().toLowerCase();
      var dbUsrDel = readDatabaseRootRaw(folder) || {};
      if (!Array.isArray(dbUsrDel.users)) dbUsrDel.users = [];
      dbUsrDel.users = dbUsrDel.users.filter(function(u) {
        return String(u.id || "").toLowerCase() !== targetUsr && String(u.email || "").toLowerCase() !== targetUsr;
      });
      dbUsrDel.revision = (Number(dbUsrDel.revision) || 0) + 1;
      invalidateDatabaseCache();
      putToChunkedCache(writeDatabaseRootObject(folder, dbUsrDel), CACHE_TTL_SECONDS);
      var shUsrD = getOrCreateSheet(spreadsheet, "Usuarios", ["ID", "Nome", "Email", "Cargo / Função", "Status", "Telefone", "Data Cadastro"]);
      writeRowsToSheet(shUsrD, dbUsrDel.users.map(function(u) {
        return [u.id || "", u.name || "", u.email || "", u.role || "", u.status || "Ativo", u.contact || "", u.createdAt || ""];
      }));
      return jsonResponse({ status: "success", usersCount: dbUsrDel.users.length });
    }

    if (action === "SAVE_AUTOMATION" && payload.automation) {
      var aObj = payload.automation;
      var dbAut = readDatabaseRootRaw(folder) || {};
      if (!Array.isArray(dbAut.automations)) dbAut.automations = [];
      var aIdx = -1;
      for (var aui = 0; aui < dbAut.automations.length; aui++) {
        if (String(dbAut.automations[aui].id) === String(aObj.id)) { aIdx = aui; break; }
      }
      if (aIdx >= 0) dbAut.automations[aIdx] = Object.assign({}, dbAut.automations[aIdx], aObj);
      else dbAut.automations.unshift(aObj);
      dbAut.revision = (Number(dbAut.revision) || 0) + 1;
      invalidateDatabaseCache();
      putToChunkedCache(writeDatabaseRootObject(folder, dbAut), CACHE_TTL_SECONDS);
      var shAut = getOrCreateSheet(spreadsheet, "Automacoes", ["ID", "Nome", "Categoria", "Ativo", "Execuções", "Config JSON"]);
      writeRowsToSheet(shAut, dbAut.automations.map(function(au) {
        return [au.id || "", au.name || "", au.category || "Geral", au.active ? "Sim" : "Não", Number(au.runs || 0), JSON.stringify(au)];
      }));
      return jsonResponse({ status: "success", automation: aObj });
    }

    if (action === "DELETE_AUTOMATION") {
      var delAutId = String(payload.automationId || payload.id || "").trim();
      var dbAutD = readDatabaseRootRaw(folder) || {};
      if (!Array.isArray(dbAutD.automations)) dbAutD.automations = [];
      dbAutD.automations = dbAutD.automations.filter(function(au) { return String(au.id) !== delAutId; });
      dbAutD.revision = (Number(dbAutD.revision) || 0) + 1;
      invalidateDatabaseCache();
      putToChunkedCache(writeDatabaseRootObject(folder, dbAutD), CACHE_TTL_SECONDS);
      var shAutD = getOrCreateSheet(spreadsheet, "Automacoes", ["ID", "Nome", "Categoria", "Ativo", "Execuções", "Config JSON"]);
      writeRowsToSheet(shAutD, dbAutD.automations.map(function(au) {
        return [au.id || "", au.name || "", au.category || "Geral", au.active ? "Sim" : "Não", Number(au.runs || 0), JSON.stringify(au)];
      }));
      return jsonResponse({ status: "success", automationsCount: dbAutD.automations.length });
    }

    // 2.6 PERSISTÊNCIA DE INTEGRAÇÕES EXTERNAS NO DRIVE + SHEETS
    if (action === "SYNC_INTEGRATIONS_STORE" && payload.store) {
      saveIntegrationsStoreToDrive(folder, spreadsheet, payload.store);
      return jsonResponse({ status: "success", message: "Integrações externas sincronizadas no Google Drive/Sheets." });
    }

    if (action === "GET_INTEGRATIONS_STORE") {
      var intStore = readIntegrationsStoreFromDrive(folder);
      return jsonResponse({ status: "success", store: intStore });
    }

    // =========================================================================
    // CONFIGURAR OU ATUALIZAR CHAVE DE SEGURANÇA (API SECRET)
    // =========================================================================
    if (action === "SET_API_SECRET") {
      var newSecret = String((payload.data && payload.data.newSecret) || payload.newSecret || payload.secret || "").trim();
      if (newSecret) {
        PropertiesService.getScriptProperties().setProperty("API_SECRET", newSecret);
        return jsonResponse({
          status: "success",
          message: "Chave de segurança (API Secret) ativada com sucesso no motor! Todas as conexões passam a exigir o Token."
        });
      } else {
        PropertiesService.getScriptProperties().deleteProperty("API_SECRET");
        return jsonResponse({
          status: "success",
          message: "Chave de segurança removida com sucesso. O motor voltou ao modo público flexível."
        });
      }
    }

    // =========================================================================
    // FORÇAR LEITURA AUTORITATIVA DAS ABAS DO GOOGLE SHEETS (REVELA OCULTOS + RESPEITA EXCLUSÕES MANUAIS)
    // =========================================================================
    if (action === "FORCE_READ_SHEETS" || action === "RECOVER_FROM_SHEETS" || action === "force_read") {
      var forcedData = readDatabaseRootRaw(folder) || {};
      forcedData = mergeSpreadsheetRecoveryIntoDb(spreadsheet, forcedData, { authoritative: true, folder: folder });
      forcedData.ultimoBackup = new Date().toISOString();
      forcedData.revision = (Number(forcedData.revision) || 0) + 1;

      invalidateDatabaseCache();
      var serializedForced = writeDatabaseRootObject(folder, forcedData);
      putToChunkedCache(serializedForced, CACHE_TTL_SECONDS);

      return jsonResponse({
        status: "success",
        authoritative: true,
        message: "Linhas ocultas liberadas e planilha sincronizada! " + (forcedData.leads ? forcedData.leads.length : 0) + " leads e " + (forcedData.landingPages ? forcedData.landingPages.length : 0) + " LPs ativos no Sheets.",
        leadsCount: forcedData.leads ? forcedData.leads.length : 0,
        pagesCount: forcedData.landingPages ? forcedData.landingPages.length : 0,
        spreadsheetName: spreadsheet.getName(),
        spreadsheetUrl: spreadsheet.getUrl(),
        data: forcedData
      });
    }

    // =========================================================================
    // SALVAR / ATUALIZAR UMA ÚNICA LANDING PAGE (SUB-SEGUNDO NO SHEETS + DRIVE + CACHE)
    // =========================================================================
    if (action === "SAVE_LANDING_PAGE" || action === "UPSERT_LANDING_PAGE" || action === "SAVE_LP") {
      var rawIncomingLp = payload.landingPage || payload.page || payload.lp || (payload.data && (payload.data.landingPage || payload.data.page || payload.data)) || {};
      var savedLp = normalizeLandingPageModel(rawIncomingLp);
      var saveIsoNow = new Date().toISOString();
      if (!savedLp.id) savedLp.id = "lp_" + new Date().getTime();
      savedLp.updatedAt = saveIsoNow;
      savedLp.updated_at = saveIsoNow;
      if (!savedLp.createdAt && !savedLp.created_at) {
        savedLp.createdAt = saveIsoNow;
        savedLp.created_at = saveIsoNow;
      }

      // Grava arquivo JSON individual 100% lossless no Drive (nunca trunca mesmo com fotos em Base64)
      writeLpFileToDrive(folder, savedLp);
      upsertSingleLandingPageInSheet(spreadsheet, savedLp);

      var dbSaveLp = readDatabaseRootRaw(folder) || {
        leads: [],
        landingPages: [],
        surveys: [],
        surveyResponses: [],
        products: [],
        tasks: [],
        pipelines: [],
        playbooks: []
      };
      if (!Array.isArray(dbSaveLp.landingPages)) dbSaveLp.landingPages = [];
      if (Array.isArray(dbSaveLp.deletedLpIds)) {
        dbSaveLp.deletedLpIds = dbSaveLp.deletedLpIds.filter(function(did) {
          return String(did) !== String(savedLp.id) && (!savedLp.slug || String(did) !== String(savedLp.slug));
        });
      }
      var existingLpIdx = dbSaveLp.landingPages.findIndex(function(p) {
        return p && (p.id === savedLp.id || (savedLp.slug && p.slug === savedLp.slug));
      });
      if (existingLpIdx !== -1) {
        var existingItem = dbSaveLp.landingPages[existingLpIdx];
        invalidateLpCache(existingItem);
        dbSaveLp.landingPages[existingLpIdx] = mergeSingleLandingPageCandidate(savedLp, existingItem);
        savedLp = dbSaveLp.landingPages[existingLpIdx];
      } else {
        dbSaveLp.landingPages.unshift(savedLp);
      }
      dbSaveLp.activePreviewPage = savedLp;
      dbSaveLp.revision = (Number(dbSaveLp.revision) || 0) + 1;
      dbSaveLp.ultimoBackup = saveIsoNow;

      var serializedSingleLpDb = writeDatabaseRootObject(folder, dbSaveLp);
      putToChunkedCache(serializedSingleLpDb, CACHE_TTL_SECONDS);

      var linkedSurveySave = (savedLp.surveyId && Array.isArray(dbSaveLp.surveys)) ? findSurveyInDb(dbSaveLp, savedLp.surveyId) : null;
      putLpToCache(savedLp.id, savedLp, linkedSurveySave, dbSaveLp.company || null);
      if (savedLp.slug) putLpToCache(savedLp.slug, savedLp, linkedSurveySave, dbSaveLp.company || null);
      if (savedLp.previewToken) putLpToCache(savedLp.previewToken, savedLp, linkedSurveySave, dbSaveLp.company || null);

      return jsonResponse({
        status: "success",
        revision: dbSaveLp.revision,
        landingPage: savedLp,
        lp: savedLp,
        page: savedLp,
        message: "Landing Page gravada atomicamente no Sheets e Drive!"
      });
    }

    // =========================================================================
    // REGISTRAR VISITA DE LANDING PAGE
    // =========================================================================
    if (action === "RECORD_LP_VISIT" || action === "INCREMENT_LP_VISIT" || action === "lp_visit") {
      var targetId = payload.lpId || payload.id || payload.pageId || payload.slug || (payload.data && (payload.data.lpId || payload.data.id || payload.data.slug)) || "";
      var targetTitle = payload.landingPageTitle || payload.pageTitle || payload.title || (payload.data && (payload.data.title || payload.data.pageTitle)) || "";
      var visitRes = handleRecordLpVisit(folder, targetId, targetTitle, spreadsheet);

      return jsonResponse({
        status: "success",
        visits: visitRes.visits,
        conv: visitRes.conv,
        message: "Visita registrada com sucesso na planilha!"
      });
    }

    // =========================================================================
    // SUBMETER NOVO LEAD VIA LANDING PAGE (ATÔMICO NO DRIVE + SHEETS + CACHE)
    // =========================================================================
    if (action === "SUBMIT_LP_LEAD") {
      var lead = payload.lead || (payload.data && payload.data.lead) || {};
      var now = new Date();
      var dateFormatted = formatDate(now);
      var isoNow = now.toISOString();
      var leadId = lead.id || ("lead_" + Utilities.getUuid());
      var isTestMode = (payload.isTest === true || lead.isTest === true || (payload.data && payload.data.isTest === true));
      var lpTitle = lead.landingPageTitle || lead.pageTitle || "Landing Page";
      var lpId = lead.landingPageId || lead.pageId || "";
      var resolvedLeadPipe = String(lead.pipelineId || lead.pipeline_id || "").trim() || (
        String(lead.temperature || "").toLowerCase().indexOf("quente") !== -1 ? "sdr" :
        String(lead.temperature || "").toLowerCase().indexOf("morno") !== -1 ? "bdr" : "prospection"
      );
      var rawLeadStage = String(lead.stage || "").trim();
      var rawLeadStageLow = rawLeadStage.toLowerCase();
      var resolvedLeadStage = (!rawLeadStage || rawLeadStageLow === "leads" || rawLeadStageLow === "lead" || rawLeadStageLow === "oportunidade" || rawLeadStageLow === "novo")
        ? (resolvedLeadPipe === "sdr" ? "Lead/Oportunidade Recebida" : resolvedLeadPipe === "bdr" ? "Prospect Alvo" : resolvedLeadPipe === "sales" ? "Reunião Agendada" : "Novo Lead")
        : rawLeadStage;

      if (isTestMode) {
        var testSheet = getOrCreateSheet(spreadsheet, "leadtest", [
          "Data / Hora", "ID Lead", "Landing Page (Título)", "ID Landing Page", "Nome", "WhatsApp", "E-mail", "Empresa", "Origem", "UTM Source", "UTM Medium", "UTM Campaign", "Respostas / Quiz", "Status"
        ]);
        var answersStrT = typeof lead.answers === "object" ? JSON.stringify(lead.answers) : (lead.answers || "");
        var utmT = lead.utm || {};
        testSheet.appendRow([
          dateFormatted, leadId, lpTitle, lpId, lead.name || "", lead.whatsapp || "", lead.email || "", lead.company || "",
          lead.source || "Landing Page (Teste)", utmT.utm_source || utmT.source || "", utmT.utm_medium || utmT.medium || "",
          utmT.utm_campaign || utmT.campaign || "", answersStrT, "Lead de Teste"
        ]);
      } else {
        var lpLeadsSheet = getOrCreateSheet(spreadsheet, "Leads_LandingPages", [
          "Data / Hora", "ID Lead", "Landing Page (Título)", "ID Landing Page", "Nome", "WhatsApp", "E-mail", "Empresa", "Origem", "UTM Source", "UTM Medium", "UTM Campaign", "Respostas / Quiz", "Status"
        ]);
        var answersStr = typeof lead.answers === "object" ? JSON.stringify(lead.answers) : (lead.answers || "");
        var utm = lead.utm || {};
        lpLeadsSheet.appendRow([
          dateFormatted, leadId, lpTitle, lpId, lead.name || "", lead.whatsapp || "", lead.email || "", lead.company || "",
          lead.source || "Landing Page", utm.utm_source || utm.source || "", utm.utm_medium || utm.medium || "",
          utm.utm_campaign || utm.campaign || "", answersStr, "Novo Lead"
        ]);

        var mainLeadsSheet = getOrCreateSheet(spreadsheet, "Leads", [
          "ID", "Nome", "Empresa", "Email", "WhatsApp", "Valor", "Fase / Etapa", "Responsável", "Temperatura", "Origem", "Score", "Tags", "Data Cadastro", "Última Interação", "ID Pipeline", "Data Movimentação"
        ]);
        mainLeadsSheet.appendRow([
          leadId, lead.name || "", lead.company || "", lead.email || "", lead.whatsapp || "",
          Number(lead.value || 0), resolvedLeadStage, lead.owner || "Inbound LP", lead.temperature || "Quente",
          lead.source || ("LP: " + lpTitle), Number(lead.score || 85),
          "LP, " + lpTitle, isoNow, "Capturado via Landing Page: " + lpTitle,
          resolvedLeadPipe, ""
        ]);

        updateLandingPageLeadCount(spreadsheet, lpId, lpTitle);
      }

      // Atualiza JSON raiz + Cache em Chunks atomicamente
      var dbObj = readDatabaseRootRaw(folder) || {};
      if (!Array.isArray(dbObj.leads)) dbObj.leads = [];
      var existingIdx = dbObj.leads.findIndex(function(item) { return item && item.id === leadId; });
      var newLeadObj = {
        id: leadId,
        name: lead.name || "Lead Capturado",
        company: lead.company || (lead.name ? (lead.name + " (LP: " + lpTitle + ")") : "Empresa"),
        email: lead.email || "",
        whatsapp: lead.whatsapp || "",
        value: Number(lead.value || 0),
        stage: resolvedLeadStage,
        owner: lead.owner || "Inbound LP",
        pipelineId: resolvedLeadPipe,
        source: lead.source || ("LP: " + lpTitle),
        classification: isTestMode ? "Lead Teste" : "Lead",
        temperature: lead.temperature || "Quente",
        landingPage: lpTitle,
        landingPageId: lpId,
        pageId: lpId,
        pageTitle: lpTitle,
        tags: isTestMode ? ["leadtest", "modo-teste", "landing-page"] : ["inbound", "landing-page"],
        score: Number(lead.score || 85),
        quizAnswers: lead.answers || {},
        utms: lead.utm || {},
        customFields: lead.customFields || {},
        isTest: isTestMode,
        createdAt: isoNow,
        submittedAt: isoNow
      };

      if (existingIdx !== -1) {
        dbObj.leads[existingIdx] = Object.assign({}, dbObj.leads[existingIdx], newLeadObj);
      } else {
        dbObj.leads.unshift(newLeadObj);
      }

      if (!isTestMode && Array.isArray(dbObj.landingPages)) {
        dbObj.landingPages.forEach(function(lp) {
          if (!lp) return;
          if ((lpId && (lp.id === lpId || lp.slug === lpId)) || (lpTitle && (lp.title === lpTitle || lp.name === lpTitle))) {
            lp.leads = (Number(lp.leads || lp.leads_count) || 0) + 1;
            lp.leads_count = lp.leads;
            lp.visits = Math.max(Number(lp.visits || lp.viewsCount) || 0, lp.leads);
            lp.viewsCount = lp.visits;
            lp.conv = Math.min(100, Math.round((lp.leads / lp.visits) * 100));
            lp.updated_at = isoNow;
          }
        });
      }

      dbObj.revision = (Number(dbObj.revision) || 0) + 1;
      dbObj.ultimoBackup = isoNow;
      var serializedLeadDb = writeDatabaseRootObject(folder, dbObj);
      putToChunkedCache(serializedLeadDb, CACHE_TTL_SECONDS);

      return jsonResponse({
        status: "success",
        leadId: leadId,
        isTest: isTestMode,
        message: isTestMode
          ? "Lead de teste capturado e registrado na aba [leadtest]!"
          : "Lead capturado com sucesso na Landing Page e registrado nas planilhas e nuvem!"
      });
    }

    // =========================================================================
    // RESPOSTA DE PESQUISA / DIAGNÓSTICO (ATÔMICO NO DRIVE + SHEETS + CACHE)
    // =========================================================================
    if (action === "SUBMIT_SURVEY_RESPONSE") {
      var sr = payload.surveyResponse || payload.response || (payload.data && payload.data.surveyResponse) || {};
      var nowS = new Date();
      var dateFormattedS = formatDate(nowS);
      var isoNowS = nowS.toISOString();
      var responseId = sr.id || ("resp_" + Utilities.getUuid());
      var surveyName = sr.surveyName || "Pesquisa";
      var surveyId = sr.surveyId || "pesquisa_geral";

      var generalSheet = getOrCreateSheet(spreadsheet, "Respostas_Gerais", [
        "Data / Hora", "ID Resposta", "Pesquisa (Nome)", "ID Pesquisa", "Nome Participante", "WhatsApp", "E-mail", "Empresa", "Score", "Temperatura", "Respostas Completas"
      ]);
      generalSheet.appendRow([
        dateFormattedS, responseId, surveyName, surveyId, sr.leadName || "", sr.leadWhatsapp || "",
        sr.leadEmail || "", sr.leadCompany || "", sr.score || 0, sr.temperature || "Morno", JSON.stringify(sr.answers || {})
      ]);

      var safeSheetName = buildSafeSurveySheetName(surveyName);
      var questionsList = Array.isArray(sr.questions) ? sr.questions : [];
      var questionHeaders = [];
      var questionIds = [];
      if (questionsList.length > 0) {
        questionsList.forEach(function(q) {
          questionHeaders.push(q.question || q.title || q.id);
          questionIds.push(q.id);
        });
      } else if (sr.answers && typeof sr.answers === "object") {
        Object.keys(sr.answers).forEach(function(key) {
          questionHeaders.push("Questão " + key);
          questionIds.push(key);
        });
      }

      var specificHeaders = [
        "Data / Hora", "ID Resposta", "Nome Participante", "WhatsApp", "E-mail", "Empresa", "Score (0-100)", "Classificação / Temperatura"
      ].concat(questionHeaders);
      var specificSheet = getOrCreateSheet(spreadsheet, safeSheetName, specificHeaders);
      var answerRow = [
        dateFormattedS, responseId, sr.leadName || "", sr.leadWhatsapp || "", sr.leadEmail || "",
        sr.leadCompany || "", sr.score || 0, sr.temperature || "Morno"
      ];
      questionIds.forEach(function(qId) {
        var ansVal = (sr.answers && sr.answers[qId] !== undefined) ? sr.answers[qId] : "";
        if (typeof ansVal === "object") ansVal = JSON.stringify(ansVal);
        answerRow.push(ansVal);
      });
      specificSheet.appendRow(answerRow);

      var dbSr = readDatabaseRootRaw(folder) || {};
      if (!Array.isArray(dbSr.surveyResponses)) dbSr.surveyResponses = [];
      dbSr.surveyResponses.unshift({
        id: responseId,
        surveyId: surveyId,
        survey_id: surveyId,
        surveyName: surveyName,
        leadName: sr.leadName || "Participante",
        leadWhatsapp: sr.leadWhatsapp || "",
        leadEmail: sr.leadEmail || "",
        leadCompany: sr.leadCompany || "",
        score: Number(sr.score || 0),
        temperature: sr.temperature || "Morno",
        answers: sr.answers || {},
        completedAt: isoNowS,
        created_at: isoNowS
      });

      if (Array.isArray(dbSr.surveys)) {
        dbSr.surveys.forEach(function(s) {
          if (s && (s.id === surveyId || s.slug === surveyId)) {
            s.completions = (Number(s.completions) || 0) + 1;
            s.updatedAt = isoNowS;
          }
        });
      }

      if (sr.leadName || sr.leadWhatsapp || sr.leadEmail) {
        var leadsSheet = getOrCreateSheet(spreadsheet, "Leads", [
          "ID", "Nome", "Empresa", "Email", "WhatsApp", "Valor", "Fase / Etapa", "Responsável", "Temperatura", "Origem", "Score", "Tags", "Data Cadastro", "Última Interação", "ID Pipeline", "Data Movimentação"
        ]);
        var srvLeadId = "lead_srv_" + Utilities.getUuid();
        leadsSheet.appendRow([
          srvLeadId, sr.leadName || "", sr.leadCompany || "", sr.leadEmail || "", sr.leadWhatsapp || "",
          sr.temperature === "Quente" ? 8500 : 3500, sr.temperature === "Quente" ? "Oportunidade" : "Leads", "",
          sr.temperature || "Morno", "Pesquisa: " + surveyName, sr.score || 0, "Pesquisa, " + surveyName,
          isoNowS, "Respondeu Pesquisa: " + surveyName + " (Score: " + (sr.score || 0) + ")", "prospection", ""
        ]);

        if (!Array.isArray(dbSr.leads)) dbSr.leads = [];
        dbSr.leads.unshift({
          id: srvLeadId,
          name: sr.leadName || "Participante",
          company: sr.leadCompany || ((sr.leadName || "Participante") + " (Pesquisa)"),
          email: sr.leadEmail || "",
          whatsapp: sr.leadWhatsapp || "",
          value: sr.temperature === "Quente" ? 8500 : 3500,
          stage: sr.temperature === "Quente" ? "Oportunidade" : "Leads",
          owner: "Inbound Pesquisa",
          pipelineId: "prospection",
          temperature: sr.temperature || "Morno",
          source: "Pesquisa: " + surveyName,
          score: Number(sr.score || 0),
          tags: ["pesquisa", "min-qualificado"],
          surveyAnswers: sr.answers || {},
          createdAt: isoNowS
        });
      }

      dbSr.revision = (Number(dbSr.revision) || 0) + 1;
      dbSr.ultimoBackup = isoNowS;
      var serializedSrDb = writeDatabaseRootObject(folder, dbSr);
      putToChunkedCache(serializedSrDb, CACHE_TTL_SECONDS);

      return jsonResponse({
        status: "success",
        responseId: responseId,
        sheetName: safeSheetName,
        message: "Resposta registrada com sucesso na tabela [" + safeSheetName + "] e nuvem!"
      });
    }

    // =========================================================================
    // CHECKPOINT / RESTAURAÇÃO / RESET TOTAL COM CHECKPOINT
    // =========================================================================
    if (action === "RESET_SYSTEM") {
      var tsReset = formatDate(new Date()).replace(/:/g, "-");
      var existingRawReset = readDatabaseRootRaw(folder) || {};
      var clientBackupReset = (payload.clientBackup && typeof payload.clientBackup === "object")
        ? payload.clientBackup
        : ((payload.data && typeof payload.data === "object") ? payload.data : {});
      var snapshotBase = mergeDatabaseObjects(existingRawReset, clientBackupReset);
      try {
        snapshotBase = mergeSpreadsheetRecoveryIntoDb(spreadsheet, snapshotBase, { authoritative: false, folder: folder });
      } catch (eRecReset) {}

      var checkpointFileNameReset = "Checkpoint-PreReset-" + tsReset + ".json";
      var snapshotObjReset = Object.assign({}, snapshotBase, {
        checkpointType: "pre_reset",
        exportedAt: new Date().toISOString()
      });
      var snapshotJsonStr = JSON.stringify(snapshotObjReset, null, 2);
      folder.createFile(checkpointFileNameReset, snapshotJsonStr, MimeType.PLAIN_TEXT);

      var backupFolderReset = getOrCreateFolder(BACKUP_FOLDER_NAME, folder);
      backupFolderReset.createFile(checkpointFileNameReset, snapshotJsonStr, MimeType.PLAIN_TEXT);
      var ssBackupName = "SHEETS_PRE_RESET_" + tsReset;
      DriveApp.getFileById(spreadsheet.getId()).makeCopy(ssBackupName, backupFolderReset);

      pruneLpFolderToIds(folder, []);
      invalidateLpCache(snapshotBase.landingPages || []);
      invalidateSurveyCache(snapshotBase.surveys || []);

      var nowResetIso = new Date().toISOString();
      var preservedPipelines = (Array.isArray(clientBackupReset.pipelines) && clientBackupReset.pipelines.length > 0)
        ? clientBackupReset.pipelines
        : (Array.isArray(existingRawReset.pipelines) ? existingRawReset.pipelines : []);

      var cleanZeroDb = {
        leads: [],
        leads_landing_pages: [],
        landingPages: [],
        surveys: [],
        surveyResponses: [],
        tasks: [],
        products: [],
        pipelines: preservedPipelines,
        historico_pipeline: [],
        playbooks: [],
        objections: [],
        automations: [],
        handoffRules: [],
        stageWorkflows: {},
        marketingInvestments: [],
        users: [],
        company: clientBackupReset.company || existingRawReset.company || { id: "00000000-0000-0000-0000-000000000000", name: "Minha Empresa" },
        aiConfig: clientBackupReset.aiConfig || existingRawReset.aiConfig || null,
        visibility: clientBackupReset.visibility || existingRawReset.visibility || null,
        slaThresholds: clientBackupReset.slaThresholds || existingRawReset.slaThresholds || { alerta: 24, critico: 48, vencido: 72 },
        leadRoutingConfig: clientBackupReset.leadRoutingConfig || existingRawReset.leadRoutingConfig || null,
        rolePermissions: clientBackupReset.rolePermissions || existingRawReset.rolePermissions || null,
        roleModulePermissions: clientBackupReset.roleModulePermissions || existingRawReset.roleModulePermissions || null,
        userModulePermissions: clientBackupReset.userModulePermissions || existingRawReset.userModulePermissions || {},
        workingDays: Array.isArray(clientBackupReset.workingDays) ? clientBackupReset.workingDays : (existingRawReset.workingDays || [1, 2, 3, 4, 5]),
        holidays: Array.isArray(clientBackupReset.holidays) ? clientBackupReset.holidays : (existingRawReset.holidays || []),
        funnelTypes: Array.isArray(clientBackupReset.funnelTypes) ? clientBackupReset.funnelTypes : (existingRawReset.funnelTypes || ["Voucher", "Ebook", "Webinar", "Diagnóstico"]),
        deletedLpIds: [],
        activePreviewPage: null,
        lpAnalytics: {},
        automationLogs: [],
        brandIdentity: clientBackupReset.brandIdentity || existingRawReset.brandIdentity || null,
        agendaEvents: [],
        agendaSchedules: [],
        agendaBlocks: [],
        agendaBookings: [],
        agendaFormFields: [],
        agendaFormResponses: [],
        agendaWaitlist: [],
        agendaCustomItems: [],
        agendaGoals: [],
        skipStarterSeeds: true,
        systemResetZero: true,
        resetAt: nowResetIso,
        ultimoBackup: nowResetIso,
        revision: (Number(existingRawReset.revision) || 0) + 1,
        versao: "3.5-ZeroReset"
      };

      // Garante cabeçalhos limpos nas abas padrão e depois limpa 100% das linhas de dados (linha 2 até maxRows) em todas as abas
      syncDataToGoogleSheets(spreadsheet, cleanZeroDb);
      var allResetSheets = spreadsheet.getSheets();
      for (var rsi = 0; rsi < allResetSheets.length; rsi++) {
        var rSheet = allResetSheets[rsi];
        unhideSheetRowsAndFilters(rSheet);
        var rMaxRows = rSheet.getMaxRows();
        var rMaxCols = Math.max(rSheet.getMaxColumns(), rSheet.getLastColumn(), 1);
        if (rMaxRows > 1) {
          rSheet.getRange(2, 1, rMaxRows - 1, rMaxCols).clearContent();
        }
      }

      invalidateDatabaseCache();
      try { CacheService.getScriptCache().remove(LP_INDEX_CACHE_KEY); } catch (eIdxClr) {}
      var serializedZeroDb = writeDatabaseRootObject(folder, cleanZeroDb);
      putToChunkedCache(serializedZeroDb, CACHE_TTL_SECONDS);

      return jsonResponse({
        status: "success",
        checkpointFileName: checkpointFileNameReset,
        spreadsheetBackupName: ssBackupName,
        spreadsheetName: spreadsheet.getName(),
        spreadsheetUrl: spreadsheet.getUrl(),
        spreadsheetId: spreadsheet.getId(),
        revision: cleanZeroDb.revision,
        data: cleanZeroDb,
        message: "Checkpoint gerado (" + checkpointFileNameReset + ") e planilha zerada com sucesso!"
      });
    }

    if (action === "create_checkpoint") {
      var timestamp = formatDate(new Date());
      var checkpointName = "Checkpoint-" + timestamp + ".json";
      var content = JSON.stringify(payload.data || payload, null, 2);
      folder.createFile(checkpointName, content, MimeType.PLAIN_TEXT);

      var backupFolder = getOrCreateFolder(BACKUP_FOLDER_NAME, folder);
      DriveApp.getFileById(spreadsheet.getId()).makeCopy("SHEETS_SNAPSHOT_" + timestamp, backupFolder);

      return jsonResponse({ status: "success", fileName: checkpointName, message: "Checkpoint salvo com sucesso!" });
    }

    if (action === "set_as_root") {
      var srcFileName = payload.fileName;
      var srcFiles = folder.getFilesByName(srcFileName);
      if (!srcFiles.hasNext()) {
        return jsonResponse({ status: "error", message: "Arquivo de checkpoint não encontrado." }, 404);
      }
      var srcContent = srcFiles.next().getBlob().getDataAsString("UTF-8");
      var parsedContent = JSON.parse(srcContent);
      parsedContent.skipStarterSeeds = false;
      delete parsedContent.systemResetZero;
      parsedContent.ultimoBackup = new Date().toISOString();
      parsedContent.revision = (Number(parsedContent.revision) || 0) + 1;

      invalidateDatabaseCache();
      var serializedRestored = writeDatabaseRootObject(folder, parsedContent);
      syncDataToGoogleSheets(spreadsheet, parsedContent);
      if (Array.isArray(parsedContent.landingPages)) {
        invalidateLpCache(parsedContent.landingPages);
        pruneLpFolderToIds(folder, parsedContent.landingPages);
        for (var rli = 0; rli < parsedContent.landingPages.length; rli++) {
          var rLp = parsedContent.landingPages[rli];
          if (rLp && rLp.id) {
            writeLpFileToDrive(folder, rLp, true);
          }
        }
      }
      putToChunkedCache(serializedRestored, CACHE_TTL_SECONDS);

      return jsonResponse({ status: "success", content: parsedContent, message: "Checkpoint restaurado com sucesso!" });
    }

    // =========================================================================
    // EXCLUSÕES COMPLETAS EM LOTE (LEADS, LPs, PRODUTOS, TAREFAS, PESQUISAS, TESTES)
    // =========================================================================
    if (action === "DELETE_LEAD" || action === "DELETE_MULTIPLE_LEADS") {
      var rawLeadIds = payload.ids || (payload.leadId ? [payload.leadId] : (payload.id ? [payload.id] : []));
      var targetLeadIds = Array.isArray(rawLeadIds) ? rawLeadIds.map(String) : [String(rawLeadIds)];
      var leadEmail = (payload.email || "").trim().toLowerCase();
      var leadPhone = (payload.whatsapp || payload.phone || "").replace(/[^0-9]/g, "");
      var leadIdSet = {};
      targetLeadIds.forEach(function(id) { if (id) leadIdSet[id] = true; });

      var matchesLeadRow = function(rId, rEmail, rPhone) {
        var cleanEmail = String(rEmail || "").trim().toLowerCase();
        var cleanPhone = String(rPhone || "").replace(/[^0-9]/g, "");
        return Boolean(
          (rId && leadIdSet[String(rId)]) ||
          (leadEmail && cleanEmail === leadEmail) ||
          (leadPhone && leadPhone.length >= 8 && cleanPhone === leadPhone)
        );
      };

      var mainLeads = spreadsheet.getSheetByName("Leads");
      if (mainLeads) {
        unhideSheetRowsAndFilters(mainLeads);
        var mRows = mainLeads.getDataRange().getValues();
        var filteredMain = [];
        for (var mi = 1; mi < mRows.length; mi++) {
          if (!matchesLeadRow(mRows[mi][0], mRows[mi][3], mRows[mi][4])) {
            filteredMain.push(mRows[mi]);
          }
        }
        writeRowsToSheet(mainLeads, filteredMain);
      }

      var llSheet = spreadsheet.getSheetByName("Leads_LandingPages");
      if (llSheet) {
        unhideSheetRowsAndFilters(llSheet);
        var llRows = llSheet.getDataRange().getValues();
        var filteredLl = [];
        for (var lli = 1; lli < llRows.length; lli++) {
          if (!matchesLeadRow(llRows[lli][1], llRows[lli][6], llRows[lli][5])) {
            filteredLl.push(llRows[lli]);
          }
        }
        writeRowsToSheet(llSheet, filteredLl);
      }

      var dbRootL = readDatabaseRootRaw(folder);
      if (dbRootL) {
        if (Array.isArray(dbRootL.leads)) {
          dbRootL.leads = dbRootL.leads.filter(function(l) {
            return l && !matchesLeadRow(l.id, l.email, l.whatsapp);
          });
        }
        if (Array.isArray(dbRootL.leads_landing_pages)) {
          dbRootL.leads_landing_pages = dbRootL.leads_landing_pages.filter(function(l) {
            return l && !matchesLeadRow(l.id || l["ID Lead"], l.email || l["E-mail"], l.whatsapp || l["WhatsApp"]);
          });
        }
        dbRootL.revision = (Number(dbRootL.revision) || 0) + 1;
        putToChunkedCache(writeDatabaseRootObject(folder, dbRootL), CACHE_TTL_SECONDS);
      } else {
        invalidateDatabaseCache();
      }

      return jsonResponse({
        status: "success",
        deletedIds: targetLeadIds,
        message: "Lead(s) excluído(s) permanentemente!"
      });
    }

    if (action === "DELETE_LANDING_PAGE" || action === "DELETE_LP" || action === "DELETE_MULTIPLE_LANDING_PAGES") {
      var rawIds = payload.ids || (payload.landingPageId ? [payload.landingPageId] : (payload.pageId ? [payload.pageId] : []));
      var targetIds = Array.isArray(rawIds) ? rawIds.map(String) : [String(rawIds)];
      var targetTitle = String(payload.landingPageTitle || payload.pageTitle || "").trim();
      var targetSlug = String(payload.slug || "").trim();
      var idSet = {};
      var matchedDeletedLps = [];
      targetIds.forEach(function(id) { if (id) idSet[id] = true; });

      var lpSheetDel = spreadsheet.getSheetByName("Landing_Pages");
      if (lpSheetDel) {
        unhideSheetRowsAndFilters(lpSheetDel);
        var lpData = lpSheetDel.getDataRange().getValues();
        var filteredLps = [];
        for (var i = 1; i < lpData.length; i++) {
          var rowId = String(lpData[i][0] || "");
          var rowTitle = String(lpData[i][1] || "");
          var rowSlug = String(lpData[i][2] || "");
          var shouldDelete = Boolean(
            (rowId && idSet[rowId]) ||
            (rowSlug && idSet[rowSlug]) ||
            (targetTitle && rowTitle.toLowerCase() === targetTitle.toLowerCase()) ||
            (targetSlug && rowSlug.toLowerCase() === targetSlug.toLowerCase())
          );
          if (shouldDelete) {
            if (rowId) {
              idSet[rowId] = true;
              trashLpFileInDrive(folder, rowId);
            }
            matchedDeletedLps.push({ id: rowId, slug: rowSlug, title: rowTitle });
          } else {
            filteredLps.push(lpData[i]);
          }
        }
        writeRowsToSheet(lpSheetDel, filteredLps);
      }

      targetIds.forEach(function(id) { if (id) trashLpFileInDrive(folder, id); });

      var updatedLpList = [];
      var dbLpDel = readDatabaseRootRaw(folder);
      if (dbLpDel) {
        if (Array.isArray(dbLpDel.landingPages)) {
          dbLpDel.landingPages = dbLpDel.landingPages.filter(function(p) {
            if (!p) return false;
            var pId = String(p.id || "");
            var pSlug = String(p.slug || "");
            var pTitle = String(p.title || p.name || "");
            var matchDb = Boolean(
              (pId && idSet[pId]) ||
              (pSlug && idSet[pSlug]) ||
              (targetSlug && pSlug.toLowerCase() === targetSlug.toLowerCase()) ||
              (targetTitle && pTitle.toLowerCase() === targetTitle.toLowerCase())
            );
            if (matchDb) {
              if (pId) trashLpFileInDrive(folder, pId);
              matchedDeletedLps.push(p);
              return false;
            }
            return true;
          });
          updatedLpList = dbLpDel.landingPages;
        }
        if (dbLpDel.activePreviewPage) {
          var ap = dbLpDel.activePreviewPage;
          if (
            (ap.id && idSet[String(ap.id)]) ||
            (ap.slug && (idSet[String(ap.slug)] || (targetSlug && String(ap.slug).toLowerCase() === targetSlug.toLowerCase())))
          ) {
            dbLpDel.activePreviewPage = null;
          }
        }
        if (dbLpDel.lpAnalytics && dbLpDel.lpAnalytics.configsById) {
          targetIds.forEach(function(id) {
            if (id) delete dbLpDel.lpAnalytics.configsById[id];
          });
          matchedDeletedLps.forEach(function(mp) {
            if (mp && mp.id) delete dbLpDel.lpAnalytics.configsById[mp.id];
            if (mp && mp.slug) delete dbLpDel.lpAnalytics.configsById[mp.slug];
          });
        }
        if (!Array.isArray(dbLpDel.deletedLpIds)) dbLpDel.deletedLpIds = [];
        targetIds.forEach(function(id) {
          if (id && dbLpDel.deletedLpIds.indexOf(id) === -1) dbLpDel.deletedLpIds.push(id);
        });
        rebuildLpIndexFromList(folder, updatedLpList);
        dbLpDel.revision = (Number(dbLpDel.revision) || 0) + 1;
        putToChunkedCache(writeDatabaseRootObject(folder, dbLpDel), CACHE_TTL_SECONDS);
      } else {
        invalidateDatabaseCache();
      }
      invalidateLpCache(targetIds);
      invalidateLpCache(matchedDeletedLps);
      if (targetSlug) invalidateLpCache(targetSlug);

      return jsonResponse({
        status: "success",
        deletedIds: targetIds,
        remainingCount: updatedLpList.length,
        message: "Landing Page excluída com sucesso!"
      });
    }

    if (action === "CLEAR_LP_TEST_DATA") {
      var testLpId = String(payload.landingPageId || payload.lpId || "").trim();
      var testLpTitle = String(payload.landingPageTitle || "").trim().toLowerCase();

      var sheetTest = spreadsheet.getSheetByName("leadtest");
      if (sheetTest) {
        var tRows = sheetTest.getDataRange().getValues();
        var keptTRows = [];
        for (var ti = 1; ti < tRows.length; ti++) {
          var rowLpTitle = String(tRows[ti][2] || "").toLowerCase();
          var rowLpId = String(tRows[ti][3] || "").trim();
          var isMatchT = (testLpId && rowLpId === testLpId) || (testLpTitle && rowLpTitle === testLpTitle);
          if (!isMatchT) keptTRows.push(tRows[ti]);
        }
        writeRowsToSheet(sheetTest, keptTRows);
      }

      var dbClearT = readDatabaseRootRaw(folder);
      if (dbClearT) {
        if (Array.isArray(dbClearT.leads)) {
          dbClearT.leads = dbClearT.leads.filter(function(l) {
            if (!l) return false;
            var isT = Boolean(l.isTest || l.classification === "Lead Teste" || (Array.isArray(l.tags) && l.tags.indexOf("leadtest") !== -1));
            if (!isT) return true;
            if (testLpId && (l.landingPageId === testLpId || l.pageId === testLpId)) return false;
            if (testLpTitle && String(l.pageTitle || l.landingPage || "").toLowerCase().indexOf(testLpTitle) !== -1) return false;
            return true;
          });
        }
        if (Array.isArray(dbClearT.landingPages)) {
          dbClearT.landingPages.forEach(function(lp) {
            if (lp && (lp.id === testLpId || (testLpTitle && String(lp.title || lp.name || "").toLowerCase() === testLpTitle))) {
              lp.visits = 0; lp.viewsCount = 0; lp.leads = 0; lp.leads_count = 0; lp.conv = 0;
            }
          });
        }
        dbClearT.revision = (Number(dbClearT.revision) || 0) + 1;
        putToChunkedCache(writeDatabaseRootObject(folder, dbClearT), CACHE_TTL_SECONDS);
      } else {
        invalidateDatabaseCache();
      }

      return jsonResponse({ status: "success", message: "Dados de teste da Landing Page removidos com sucesso!" });
    }

    if (action === "DELETE_PRODUCT") {
      var prodId = String(payload.productId || payload.id || "").trim();
      var prodSheet = spreadsheet.getSheetByName("Produtos");
      if (prodSheet && prodId) {
        var pRows = prodSheet.getDataRange().getValues();
        var keptP = [];
        for (var pi = 1; pi < pRows.length; pi++) {
          if (String(pRows[pi][0] || "") !== prodId) keptP.push(pRows[pi]);
        }
        writeRowsToSheet(prodSheet, keptP);
      }
      var dbProd = readDatabaseRootRaw(folder);
      if (dbProd && Array.isArray(dbProd.products)) {
        dbProd.products = dbProd.products.filter(function(p) { return p && String(p.id) !== prodId; });
        dbProd.revision = (Number(dbProd.revision) || 0) + 1;
        putToChunkedCache(writeDatabaseRootObject(folder, dbProd), CACHE_TTL_SECONDS);
      } else {
        invalidateDatabaseCache();
      }
      return jsonResponse({ status: "success", productId: prodId, message: "Produto excluído com sucesso!" });
    }

    if (action === "DELETE_TASK") {
      var taskId = String(payload.taskId || payload.id || "").trim();
      if (taskId) {
        var allTaskSheets = spreadsheet.getSheets();
        for (var tsi = 0; tsi < allTaskSheets.length; tsi++) {
          var taskSheet = allTaskSheets[tsi];
          if (String(taskSheet.getName() || "").indexOf("Tarefas_") !== 0) continue;
          var tkRows = taskSheet.getDataRange().getValues();
          var keptTk = [];
          for (var tki = 1; tki < tkRows.length; tki++) {
            if (String(tkRows[tki][0] || "") !== taskId) keptTk.push(tkRows[tki]);
          }
          writeRowsToSheet(taskSheet, keptTk);
        }
      }
      var dbTask = readDatabaseRootRaw(folder);
      if (dbTask && Array.isArray(dbTask.tasks)) {
        dbTask.tasks = dbTask.tasks.filter(function(t) { return t && String(t.id) !== taskId; });
        dbTask.revision = (Number(dbTask.revision) || 0) + 1;
        putToChunkedCache(writeDatabaseRootObject(folder, dbTask), CACHE_TTL_SECONDS);
      } else {
        invalidateDatabaseCache();
      }
      return jsonResponse({ status: "success", taskId: taskId, message: "Tarefa excluída com sucesso!" });
    }

    if (action === "DELETE_SURVEY") {
      var srvId = String(payload.surveyId || payload.id || "").trim();
      var srvName = String(payload.surveyName || payload.name || "").trim().toLowerCase();
      var srvSheet = spreadsheet.getSheetByName("Diagnosticos_Surveys");
      if (srvSheet) {
        var svRows = srvSheet.getDataRange().getValues();
        var keptSv = [];
        for (var svi = 1; svi < svRows.length; svi++) {
          var svRowId = String(svRows[svi][0] || "");
          var svRowName = String(svRows[svi][1] || "").toLowerCase();
          if ((srvId && svRowId === srvId) || (srvName && svRowName === srvName)) continue;
          keptSv.push(svRows[svi]);
        }
        writeRowsToSheet(srvSheet, keptSv);
      }
      var dbSrv = readDatabaseRootRaw(folder);
      if (dbSrv && Array.isArray(dbSrv.surveys)) {
        dbSrv.surveys = dbSrv.surveys.filter(function(s) {
          if (!s) return false;
          if (srvId && String(s.id) === srvId) return false;
          if (srvName && String(s.name || "").toLowerCase() === srvName) return false;
          return true;
        });
        dbSrv.revision = (Number(dbSrv.revision) || 0) + 1;
        putToChunkedCache(writeDatabaseRootObject(folder, dbSrv), CACHE_TTL_SECONDS);
      } else {
        invalidateDatabaseCache();
      }
      return jsonResponse({ status: "success", surveyId: srvId, message: "Pesquisa excluída com sucesso!" });
    }

    if (action === "CLEAN_DATABASE_KEEP_ONE") {
      var keepId = String(payload.keepId || "").trim();
      var dbKeep = readDatabaseRootRaw(folder);
      if (dbKeep && Array.isArray(dbKeep.landingPages)) {
        var keptPage = dbKeep.landingPages.find(function(p) { return p && (p.id === keepId || p.slug === keepId); });
        dbKeep.landingPages = keptPage ? [keptPage] : (dbKeep.landingPages.length > 0 ? [dbKeep.landingPages[0]] : []);
        syncDataToGoogleSheets(spreadsheet, dbKeep);
        dbKeep.revision = (Number(dbKeep.revision) || 0) + 1;
        putToChunkedCache(writeDatabaseRootObject(folder, dbKeep), CACHE_TTL_SECONDS);
      }
      return jsonResponse({ status: "success", keepId: keepId, message: "Banco de LPs limpo mantendo apenas 1 item!" });
    }

    if (action === "UPLOAD_MEDIA") {
      return handleFastMediaUpload(payload);
    }

    // =========================================================================
    // SALVAR / SINCRONIZAR BANCO DE DADOS COMPLETO (ESTILO SUPABASE/FIREBASE)
    // =========================================================================
    var incomingData = payload.data || payload;
    var existingData = readDatabaseRootRaw(folder);
    var mergedData = mergeDatabaseObjects(existingData, incomingData);
    mergedData.revision = Math.max(Number(existingData && existingData.revision) || 0, Number(incomingData && incomingData.revision) || 0) + 1;
    mergedData.ultimoBackup = new Date().toISOString();

    var serializedSaved = writeDatabaseRootObject(folder, mergedData);
    var skipFullSheets = (payload.skipFullSheets === true || payload.deltaOnly === true);
    if (!skipFullSheets) {
      syncDataToGoogleSheets(spreadsheet, mergedData);
    }
    putToChunkedCache(serializedSaved, CACHE_TTL_SECONDS);
    if (!skipFullSheets && Array.isArray(mergedData.landingPages)) {
      invalidateLpCache(mergedData.landingPages);
      pruneLpFolderToIds(folder, mergedData.landingPages);
      for (var lpci = 0; lpci < mergedData.landingPages.length; lpci++) {
        var curSaveLp = mergedData.landingPages[lpci];
        if (curSaveLp && curSaveLp.id) {
          writeLpFileToDrive(folder, curSaveLp, true);
          var srvSave = (curSaveLp.surveyId && Array.isArray(mergedData.surveys))
            ? findSurveyInDb(mergedData, curSaveLp.surveyId)
            : null;
          putLpToCache(curSaveLp.id, curSaveLp, srvSave, mergedData.company || null);
        }
      }
    }
    if (!skipFullSheets && Array.isArray(mergedData.surveys)) {
      for (var srvi = 0; srvi < mergedData.surveys.length; srvi++) {
        var curSaveSrv = mergedData.surveys[srvi];
        if (curSaveSrv && curSaveSrv.id) {
          putSurveyToCache(curSaveSrv.id, curSaveSrv, mergedData.company || null);
        }
      }
    }
    setupDailyBackupTrigger();

    var exportUrl = "https://docs.google.com/spreadsheets/d/" + spreadsheet.getId() + "/export?format=xlsx";

    return jsonResponse({
      status: "success",
      timestamp: new Date().getTime(),
      revision: mergedData.revision,
      spreadsheetUrl: spreadsheet.getUrl(),
      spreadsheetName: spreadsheet.getName(),
      spreadsheetId: spreadsheet.getId(),
      exportXlsxUrl: exportUrl,
      data: mergedData,
      message: "Sincronizado e tabelado com sucesso no Google Sheets e Drive!"
    });

  } catch (err) {
    return jsonResponse({ status: "error", statusCode: 500, message: err.toString() }, 500);
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch(e) {}
    }
  }
}

// =========================================================================
// LEITURA / ESCRITA FIEL DO DATABASE ROOT (PRESERVA 100% DAS LPs E CONFIGS)
// =========================================================================
function readDatabaseRootRaw(folder) {
  var rootFiles = folder.getFilesByName(ROOT_FILE_NAME);
  if (rootFiles.hasNext()) {
    try {
      var rawText = rootFiles.next().getBlob().getDataAsString("UTF-8");
      if (rawText && rawText.trim().length > 1) {
        return JSON.parse(rawText);
      }
    } catch (eDb) {}
  }
  return null;
}

function readDatabaseRootObject(folder, bypassCache) {
  if (!bypassCache) {
    var cachedStr = getFromChunkedCache();
    if (cachedStr) {
      try {
        return JSON.parse(cachedStr);
      } catch (eC) {}
    }
  }
  var raw = readDatabaseRootRaw(folder);
  if (raw && typeof raw === "object") {
    return raw;
  }
  // Apenas se database_root.json ainda não existir no Drive, recupera das abas iniciais do Sheets
  var ss = getOrCreateSpreadsheet(folder);
  var bootstrapped = mergeSpreadsheetRecoveryIntoDb(ss, {
    leads: [],
    landingPages: [],
    surveys: [],
    surveyResponses: [],
    products: [],
    tasks: [],
    pipelines: [],
    pipelineHistory: [],
    playbooks: [],
    objections: [],
    automations: [],
    handoffRules: [],
    stageWorkflows: [],
    marketingInvestments: [],
    users: []
  });
  return bootstrapped;
}

function writeDatabaseRootObject(folder, dbObj) {
  var serialized = JSON.stringify(dbObj);
  var files = folder.getFilesByName(ROOT_FILE_NAME);
  if (files.hasNext()) {
    var primaryFile = files.next();
    primaryFile.setContent(serialized);
    while (files.hasNext()) {
      try { files.next().setTrashed(true); } catch (eTr) {}
    }
  } else {
    folder.createFile(ROOT_FILE_NAME, serialized, MimeType.PLAIN_TEXT);
  }
  return serialized;
}

function getSafeLpFileName(lpId) {
  var safe = String(lpId || "").replace(/[^a-zA-Z0-9_-]/g, "_");
  return "LP_" + safe + ".json";
}

function getLpJsonFolder(folder, createIfMissing) {
  try {
    if (!folder) return null;
    var props = PropertiesService.getScriptProperties();
    var cachedId = props.getProperty("SALEAD_PROP_LP_JSON_ID");
    if (cachedId) {
      try {
        var fById = DriveApp.getFolderById(cachedId);
        if (fById && !fById.isTrashed()) return fById;
      } catch (eById) {}
    }
    var folders = folder.getFoldersByName("LandingPages_JSON");
    if (folders.hasNext()) {
      var foundF = folders.next();
      try { props.setProperty("SALEAD_PROP_LP_JSON_ID", foundF.getId()); } catch (eP) {}
      return foundF;
    }
    if (createIfMissing) {
      var createdF = folder.createFolder("LandingPages_JSON");
      try { props.setProperty("SALEAD_PROP_LP_JSON_ID", createdF.getId()); } catch (eP2) {}
      return createdF;
    }
  } catch (eF) {}
  return null;
}

function addLpKeysToIndexObj(indexObj, lpObj) {
  if (!indexObj || !lpObj || !lpObj.id) return;
  var lpId = String(lpObj.id);
  var keys = [lpId, lpObj.originalId, lpObj.slug, lpObj.previewToken];
  var slugTitle = normalizeLookupSlug(lpObj.title || lpObj.name || "");
  var slugField = normalizeLookupSlug(lpObj.slug || "");
  if (slugTitle) keys.push(slugTitle);
  if (slugField) keys.push(slugField);
  for (var i = 0; i < keys.length; i++) {
    var k = String(keys[i] || "").trim().toLowerCase();
    if (k) indexObj[k] = lpId;
  }
}

function readLpIndex(folder) {
  try {
    var cache = CacheService.getScriptCache();
    var cachedStr = cache.get(LP_INDEX_CACHE_KEY);
    if (cachedStr) {
      return JSON.parse(cachedStr);
    }
    if (!folder) return {};
    var files = folder.getFilesByName(LP_INDEX_FILE_NAME);
    if (files.hasNext()) {
      var raw = files.next().getBlob().getDataAsString("UTF-8");
      if (raw) {
        try { cache.put(LP_INDEX_CACHE_KEY, raw, LP_CACHE_TTL_SECONDS); } catch (ePut) {}
        return JSON.parse(raw);
      }
    }
  } catch (eIdx) {}
  return {};
}

function writeLpIndex(folder, indexObj) {
  try {
    if (!indexObj || typeof indexObj !== "object") return;
    var serialized = JSON.stringify(indexObj);
    try { CacheService.getScriptCache().put(LP_INDEX_CACHE_KEY, serialized, LP_CACHE_TTL_SECONDS); } catch (eC) {}
    if (!folder) return;
    var files = folder.getFilesByName(LP_INDEX_FILE_NAME);
    if (files.hasNext()) {
      files.next().setContent(serialized);
    } else {
      folder.createFile(LP_INDEX_FILE_NAME, serialized, MimeType.PLAIN_TEXT);
    }
  } catch (eWrIdx) {}
}

function rebuildLpIndexFromList(folder, lpList) {
  try {
    if (!Array.isArray(lpList)) return;
    var idx = {};
    for (var i = 0; i < lpList.length; i++) {
      addLpKeysToIndexObj(idx, lpList[i]);
    }
    writeLpIndex(folder, idx);
  } catch (eReb) {}
}

function updateLpIndexEntry(folder, lpObj) {
  try {
    if (!lpObj || !lpObj.id) return;
    var idx = readLpIndex(folder) || {};
    addLpKeysToIndexObj(idx, lpObj);
    writeLpIndex(folder, idx);
  } catch (eUpd) {}
}

function resolveLpIdFromIndex(folder, queryKey) {
  if (!queryKey) return "";
  var idx = readLpIndex(folder);
  if (!idx || typeof idx !== "object") return "";
  var qLow = String(queryKey).trim().toLowerCase();
  var qSlug = normalizeLookupSlug(queryKey);
  return idx[qLow] || (qSlug ? idx[qSlug] : "") || "";
}

function writeLpFileToDrive(folder, lpObj, skipIndexUpdate) {
  try {
    if (!folder || !lpObj || !lpObj.id) return;
    var lpFolder = getLpJsonFolder(folder, true);
    if (!lpFolder) return;
    var fileName = getSafeLpFileName(lpObj.id);
    var serialized = JSON.stringify(lpObj);
    var existing = lpFolder.getFilesByName(fileName);
    if (existing.hasNext()) {
      var f = existing.next();
      f.setContent(serialized);
      while (existing.hasNext()) {
        try { existing.next().setTrashed(true); } catch (eTr) {}
      }
    } else {
      lpFolder.createFile(fileName, serialized, MimeType.PLAIN_TEXT);
    }
    if (!skipIndexUpdate) {
      updateLpIndexEntry(folder, lpObj);
    }
  } catch (eWr) {}
}

function readLpFileFromDrive(folder, queryKey, resolvedId) {
  try {
    if (!folder) return null;
    var lpFolder = getLpJsonFolder(folder, false);
    if (!lpFolder) return null;

    var indexedId = resolvedId || resolveLpIdFromIndex(folder, queryKey) || queryKey;
    if (indexedId) {
      var directFiles = lpFolder.getFilesByName(getSafeLpFileName(indexedId));
      if (directFiles.hasNext()) {
        var txt = directFiles.next().getBlob().getDataAsString("UTF-8");
        if (txt) return normalizeLandingPageModel(JSON.parse(txt));
      }
    }

    var qLow = String(queryKey || "").trim().toLowerCase();
    var qSlug = normalizeLookupSlug(queryKey);
    var it = lpFolder.getFiles();
    while (it.hasNext()) {
      var file = it.next();
      try {
        var raw = file.getBlob().getDataAsString("UTF-8");
        if (!raw) continue;
        var parsed = JSON.parse(raw);
        if (
          (parsed.id && String(parsed.id).toLowerCase() === qLow) ||
          (parsed.slug && (String(parsed.slug).toLowerCase() === qLow || normalizeLookupSlug(parsed.slug) === qSlug)) ||
          (parsed.previewToken && String(parsed.previewToken).toLowerCase() === qLow) ||
          (qSlug && normalizeLookupSlug(parsed.title || parsed.name || "") === qSlug)
        ) {
          var normalizedMatch = normalizeLandingPageModel(parsed);
          updateLpIndexEntry(folder, normalizedMatch);
          return normalizedMatch;
        }
      } catch (eF) {}
    }
  } catch (eRd) {}
  return null;
}

function normalizeLookupSlug(val) {
  return String(val || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function findLandingPageInList(list, queryKey) {
  if (!Array.isArray(list) || !queryKey) return null;
  var qRaw = String(queryKey).trim();
  var qLow = qRaw.toLowerCase();
  var qSlug = normalizeLookupSlug(qRaw);

  for (var i = 0; i < list.length; i++) {
    var lp = list[i];
    if (!lp) continue;
    if (lp.id === qRaw || (lp.id && String(lp.id).toLowerCase() === qLow)) return lp;
    if (lp.originalId && (lp.originalId === qRaw || String(lp.originalId).toLowerCase() === qLow)) return lp;
    if (lp.slug && (lp.slug === qRaw || String(lp.slug).toLowerCase() === qLow || normalizeLookupSlug(lp.slug) === qSlug)) return lp;
    if (lp.previewToken && (lp.previewToken === qRaw || String(lp.previewToken).toLowerCase() === qLow)) return lp;
    var titleSlug = normalizeLookupSlug(lp.title || lp.name || "");
    if (titleSlug && qSlug && titleSlug === qSlug) return lp;
  }
  return null;
}

function findLandingPageInDb(db, queryKey) {
  if (!db || !Array.isArray(db.landingPages) || !queryKey) return null;
  return findLandingPageInList(db.landingPages, queryKey);
}

function parseTimestampMs(lp) {
  if (!lp) return 0;
  var rawA = lp.updatedAt ? new Date(lp.updatedAt).getTime() : 0;
  var rawB = lp.updated_at ? new Date(lp.updated_at).getTime() : 0;
  var rawC = (!rawA && !rawB && (lp.createdAt || lp.created_at)) ? new Date(lp.createdAt || lp.created_at).getTime() : 0;
  return Math.max(isNaN(rawA) ? 0 : rawA, isNaN(rawB) ? 0 : rawB, isNaN(rawC) ? 0 : rawC);
}

function normalizeLandingPageModel(lp) {
  if (!lp || typeof lp !== "object") return lp;
  var model = (lp.hero && lp.hero.model) || lp.heroModel || lp.hero_model || "split_image";
  var canonicalUpdated = lp.updatedAt || lp.updated_at || "";
  var out = Object.assign({}, lp, { heroModel: model, hero_model: model });
  if (canonicalUpdated) {
    out.updatedAt = canonicalUpdated;
    out.updated_at = canonicalUpdated;
  }
  if (out.hero && typeof out.hero === "object") {
    out.hero = Object.assign({}, out.hero, { model: model });
  }
  if (out.config && typeof out.config === "object") {
    out.config = Object.assign({}, out.config, {
      heroModel: model,
      hero: out.hero || out.config.hero
    });
  }
  return out;
}

function mergeSingleLandingPageCandidate(sheetLp, dbLp) {
  if (!sheetLp && !dbLp) return null;
  if (!sheetLp) return normalizeLandingPageModel(dbLp);
  if (!dbLp) return normalizeLandingPageModel(sheetLp);

  var sheetHasRichJson = Boolean(sheetLp.hero && (sheetLp.hero.headline || sheetLp.hero.model));
  var dbHasRichJson = Boolean(dbLp.hero && (dbLp.hero.headline || dbLp.hero.model));
  var sheetTime = parseTimestampMs(sheetLp);
  var dbTime = parseTimestampMs(dbLp);

  // Prioriza o mais recente; em empate, prioriza o registro do Sheets se completo
  var preferSheet = sheetHasRichJson && (!dbHasRichJson || sheetTime >= dbTime);
  var primary = preferSheet ? sheetLp : dbLp;
  var secondary = preferSheet ? dbLp : sheetLp;

  var merged = Object.assign({}, secondary, primary);
  var finalModel = (primary.hero && primary.hero.model) || primary.heroModel || primary.hero_model || (secondary.hero && secondary.hero.model) || secondary.heroModel || "split_image";
  merged.heroModel = finalModel;
  merged.hero = Object.assign({}, secondary.hero || {}, primary.hero || {}, { model: finalModel });
  merged.visits = Math.max(Number(sheetLp.visits || 0), Number(dbLp.visits || 0));
  merged.viewsCount = merged.visits;
  merged.leads = Math.max(Number(sheetLp.leads || 0), Number(dbLp.leads || 0));
  merged.leads_count = merged.leads;
  var bestUpdated = (parseTimestampMs(primary) >= parseTimestampMs(secondary))
    ? (primary.updatedAt || primary.updated_at || secondary.updatedAt || secondary.updated_at || "")
    : (secondary.updatedAt || secondary.updated_at || primary.updatedAt || primary.updated_at || "");
  if (bestUpdated) {
    merged.updatedAt = bestUpdated;
    merged.updated_at = bestUpdated;
  }
  return normalizeLandingPageModel(merged);
}

function rowHasAnyContent(row) {
  if (!row || !row.length) return false;
  for (var i = 0; i < row.length; i++) {
    if (String(row[i] !== null && row[i] !== undefined ? row[i] : "").trim() !== "") {
      return true;
    }
  }
  return false;
}

function parseLandingPagesFromValues(sValues) {
  var results = [];
  if (!sValues || sValues.length < 2) return results;
  function normH(val) {
    return String(val || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim();
  }
  var headersNorm = (sValues[0] || []).map(normH);

  var colId = indexOfAnyHeader(headersNorm, ["id", "id lp", "id landing page"]);
  var colTitle = indexOfAnyHeader(headersNorm, ["nome / titulo", "nome/titulo", "titulo", "nome", "landing page"]);
  if (colTitle === -1) colTitle = 1;
  var colSlug = indexOfAnyHeader(headersNorm, ["slug", "caminho", "url amigavel"]);
  if (colSlug === -1) colSlug = 2;
  var colStatus = indexOfAnyHeader(headersNorm, ["status", "estado"]);
  if (colStatus === -1) colStatus = 3;
  var colVisits = indexOfAnyHeader(headersNorm, ["visitas", "views", "acessos"]);
  if (colVisits === -1) colVisits = 4;
  var colLeads = indexOfAnyHeader(headersNorm, ["leads capturados", "leads", "conversoes"]);
  if (colLeads === -1) colLeads = 5;
  var colConv = indexOfAnyHeader(headersNorm, ["taxa conv (%)", "conversao %", "conversao"]);
  if (colConv === -1) colConv = 6;
  var colType = indexOfAnyHeader(headersNorm, ["tipo", "modelo"]);
  var colNiche = indexOfAnyHeader(headersNorm, ["nicho / oferta", "nicho", "oferta", "segmento"]);
  var colHeroModel = indexOfAnyHeader(headersNorm, ["modelo hero", "hero model"]);
  var colTheme = indexOfAnyHeader(headersNorm, ["tema", "theme"]);
  var colAccent = indexOfAnyHeader(headersNorm, ["cor destaque", "cor"]);
  var colSurveyId = indexOfAnyHeader(headersNorm, ["survey id", "id pesquisa", "pesquisa"]);
  var colExternalUrl = indexOfAnyHeader(headersNorm, ["url externa", "link externo"]);
  var colCreated = indexOfAnyHeader(headersNorm, ["data criacao", "criado em", "data"]);
  var colUpdated = indexOfAnyHeader(headersNorm, ["ultima atualizacao", "atualizado em"]);
  var colJson1 = indexOfAnyHeader(headersNorm, ["config json", "json", "config"]);
  var colJson2 = indexOfAnyHeader(headersNorm, ["config json (cont.)", "json 2"]);
  var colJson3 = indexOfAnyHeader(headersNorm, ["config json (cont. 2)", "json 3"]);

  for (var rIdx = 1; rIdx < sValues.length; rIdx++) {
    var row = sValues[rIdx];
    if (!rowHasAnyContent(row)) continue;

    var jsonStr = "";
    if (colJson1 !== -1 && row[colJson1]) jsonStr += String(row[colJson1]);
    if (colJson2 !== -1 && row[colJson2]) jsonStr += String(row[colJson2]);
    if (colJson3 !== -1 && row[colJson3]) jsonStr += String(row[colJson3]);

    var parsedJson = {};
    if (jsonStr && jsonStr.trim().charAt(0) === "{") {
      try { parsedJson = JSON.parse(jsonStr); } catch (eJson) {}
    }

    var pId = String((colId !== -1 ? row[colId] : row[0]) || parsedJson.id || ("lp_sheet_" + rIdx)).trim();
    var pTitle = String((colTitle !== -1 ? row[colTitle] : "") || parsedJson.title || parsedJson.name || "Landing Page").trim();
    var pSlug = String((colSlug !== -1 ? row[colSlug] : "") || parsedJson.slug || normalizeLookupSlug(pTitle)).trim();
    var pStatus = String((colStatus !== -1 ? row[colStatus] : row[3]) || parsedJson.status || "Ativa").trim();
    var pVisits = Number((colVisits !== -1 ? row[colVisits] : row[4]) || parsedJson.visits || 0);
    var pLeads = Number((colLeads !== -1 ? row[colLeads] : row[5]) || parsedJson.leads || 0);
    var pConv = Number(String((colConv !== -1 ? row[colConv] : row[6]) || "0").replace("%", "")) || (pVisits > 0 ? Math.round((pLeads / pVisits) * 100) : 0);
    var pHeroModel = String((colHeroModel !== -1 ? row[colHeroModel] : "") || parsedJson.heroModel || (parsedJson.hero && parsedJson.hero.model) || "").trim();
    var pTheme = String((colTheme !== -1 ? row[colTheme] : "") || parsedJson.theme || "").trim();
    var pAccent = String((colAccent !== -1 ? row[colAccent] : "") || parsedJson.accentColor || "").trim();
    var pSurveyId = String((colSurveyId !== -1 ? row[colSurveyId] : "") || parsedJson.surveyId || "").trim();
    var pExtUrl = String((colExternalUrl !== -1 ? row[colExternalUrl] : "") || parsedJson.externalUrl || "").trim();
    var pCreated = (colCreated !== -1 && row[colCreated]) ? String(row[colCreated]) : (parsedJson.createdAt || parsedJson.created_at || "");
    var pUpdated = (colUpdated !== -1 && row[colUpdated]) ? String(row[colUpdated]) : (parsedJson.updatedAt || parsedJson.updated_at || "");

    var lpObj = Object.assign({}, parsedJson, {
      id: pId,
      title: pTitle,
      name: pTitle,
      slug: pSlug,
      status: pStatus,
      visits: pVisits,
      viewsCount: pVisits,
      leads: pLeads,
      leads_count: pLeads,
      conv: pConv,
      type: (colType !== -1 && row[colType]) ? String(row[colType]) : (parsedJson.type || "COMET CRO"),
      niche: (colNiche !== -1 && row[colNiche]) ? String(row[colNiche]) : (parsedJson.niche || parsedJson.sector || "Geral")
    });

    if (pHeroModel) {
      lpObj.heroModel = pHeroModel;
      lpObj.hero = Object.assign({}, lpObj.hero || {}, { model: pHeroModel });
    }
    if (pTheme) lpObj.theme = pTheme;
    if (pAccent) lpObj.accentColor = pAccent;
    if (pSurveyId) lpObj.surveyId = pSurveyId;
    if (pExtUrl) lpObj.externalUrl = pExtUrl;
    if (pCreated) { lpObj.createdAt = pCreated; lpObj.created_at = pCreated; }
    if (pUpdated) { lpObj.updatedAt = pUpdated; lpObj.updated_at = pUpdated; }

    results.push(normalizeLandingPageModel(lpObj));
  }
  return results;
}

function readLandingPagesFromSheet(ss) {
  var results = [];
  if (!ss) return results;
  var allSheets = ss.getSheets();
  function normH(val) {
    return String(val || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim();
  }

  for (var sIdx = 0; sIdx < allSheets.length; sIdx++) {
    var curSheet = allSheets[sIdx];
    var sNameNorm = normH(curSheet.getName());
    if (sNameNorm.indexOf("lead") !== -1) continue; // NUNCA ler Leads_LandingPages como LPs!
    if (sNameNorm.indexOf("landing") === -1 && sNameNorm.indexOf("pagina") === -1 && sNameNorm !== "lps") continue;

    unhideSheetRowsAndFilters(curSheet);
    var sValues = curSheet.getDataRange().getValues();
    var parsedList = parseLandingPagesFromValues(sValues);
    for (var i = 0; i < parsedList.length; i++) {
      results.push(parsedList[i]);
    }
  }
  return results;
}

function findSurveyInDb(db, queryKey) {
  if (!db || !Array.isArray(db.surveys) || !queryKey) return null;
  var qRaw = String(queryKey).trim();
  var qLow = qRaw.toLowerCase();
  var qSlug = normalizeLookupSlug(qRaw);

  for (var i = 0; i < db.surveys.length; i++) {
    var s = db.surveys[i];
    if (!s) continue;
    if (s.id === qRaw || (s.id && String(s.id).toLowerCase() === qLow)) return s;
    if (s.slug && (s.slug === qRaw || String(s.slug).toLowerCase() === qLow || normalizeLookupSlug(s.slug) === qSlug)) return s;
    var nameSlug = normalizeLookupSlug(s.name || "");
    if (nameSlug && qSlug && nameSlug === qSlug) return s;
  }
  return null;
}

function handleRecordLpVisit(folder, targetId, targetTitle, existingSpreadsheet) {
  var ssVisit = existingSpreadsheet || getOrCreateSpreadsheet(folder);
  var lpVisits = 1;
  var lpConv = 0;

  var sheetLp = ssVisit.getSheetByName("Landing_Pages");
  if (sheetLp) {
    var vData = sheetLp.getDataRange().getValues();
    var headersV = (vData[0] || []).map(function(h) {
      return String(h || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim();
    });
    var idxVisits = headersV.indexOf("visitas") !== -1 ? headersV.indexOf("visitas") : 4;
    var idxLeads = headersV.indexOf("leads capturados") !== -1 ? headersV.indexOf("leads capturados") : 5;
    var idxConv = headersV.indexOf("taxa conv (%)") !== -1 ? headersV.indexOf("taxa conv (%)") : 6;
    var idxUpdated = headersV.indexOf("ultima atualizacao") !== -1 ? headersV.indexOf("ultima atualizacao") : (vData[0] && vData[0].length >= 16 ? 15 : 10);

    for (var vi = 1; vi < vData.length; vi++) {
      var rId = String(vData[vi][0] || "");
      var rTitle = String(vData[vi][1] || "");
      var rSlug = String(vData[vi][2] || "");
      if ((targetId && (rId === String(targetId) || rSlug === String(targetId))) || (targetTitle && rTitle === String(targetTitle))) {
        var currVisits = Number(vData[vi][idxVisits] || 0) + 1;
        var currLeads = Number(vData[vi][idxLeads] || 0);
        lpVisits = currVisits;
        lpConv = currVisits > 0 ? Math.round((currLeads / currVisits) * 100) : 0;
        vData[vi][idxVisits] = currVisits;
        vData[vi][idxConv] = lpConv + "%";
        if (idxUpdated < vData[vi].length) {
          vData[vi][idxUpdated] = new Date().toISOString();
        }
        sheetLp.getRange(vi + 1, 1, 1, vData[vi].length).setValues([vData[vi]]);
        break;
      }
    }
  }

  try {
    var dbRootObj = readDatabaseRootRaw(folder);
    if (dbRootObj && Array.isArray(dbRootObj.landingPages)) {
      dbRootObj.landingPages.forEach(function(lp) {
        if (!lp) return;
        if (lp.id === targetId || lp.slug === targetId || (targetTitle && (lp.title === targetTitle || lp.name === targetTitle))) {
          lp.visits = (Number(lp.visits) || 0) + 1;
          lp.viewsCount = lp.visits;
          lp.views_count = lp.visits;
          var leads = Number(lp.leads || lp.leads_count) || 0;
          lp.conv = Math.round((leads / lp.visits) * 100);
          lpVisits = lp.visits;
          lpConv = lp.conv;
        }
      });
      putToChunkedCache(writeDatabaseRootObject(folder, dbRootObj), CACHE_TTL_SECONDS);
    }
  } catch (eVisit) {}

  return { visits: lpVisits, conv: lpConv };
}

function parseFlexibleSheetDate(val) {
  if (!val) return new Date().toISOString();
  if (typeof val === "object" && typeof val.toISOString === "function") {
    return val.toISOString();
  }
  var s = String(val).trim();
  if (!s) return new Date().toISOString();
  var brMatch = s.match(/^(\\d{1,2})[-/](\\d{1,2})[-/](\\d{4})(?:[-T\\s]+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?)?/);
  if (brMatch) {
    var dNum = Number(brMatch[1]);
    var mNum = Number(brMatch[2]);
    var yNum = Number(brMatch[3]);
    var hh = Number(brMatch[4] || 12);
    var mm = Number(brMatch[5] || 0);
    var ss = Number(brMatch[6] || 0);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return new Date(yNum, mNum - 1, dNum, hh, mm, ss).toISOString();
    }
  }
  return s;
}

function indexOfAnyHeader(headersNorm, candidates) {
  for (var i = 0; i < candidates.length; i++) {
    var idx = headersNorm.indexOf(candidates[i]);
    if (idx !== -1) return idx;
  }
  return -1;
}

function mergeSpreadsheetRecoveryIntoDb(ss, forcedData, options) {
  options = options || {};
  var authoritative = options.authoritative === true;
  var folder = options.folder || null;

  if (!forcedData || typeof forcedData !== "object") forcedData = {};
  if (!Array.isArray(forcedData.leads)) forcedData.leads = [];
  if (!Array.isArray(forcedData.leads_landing_pages)) forcedData.leads_landing_pages = [];
  if (!Array.isArray(forcedData.landingPages)) forcedData.landingPages = [];
  if (!Array.isArray(forcedData.products)) forcedData.products = [];

  // 1. Revela todas as abas ocultas, remove filtros travados e reexibe todas as linhas/colunas ocultas no Google Sheets!
  unhideAllSheets(ss);

  function normH(val) {
    return String(val || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim();
  }

  var previousLps = forcedData.landingPages.slice();
  var prevLpById = {};
  var prevLpBySlug = {};
  previousLps.forEach(function(p) {
    if (!p) return;
    if (p.id) prevLpById[String(p.id)] = p;
    if (p.slug) prevLpBySlug[String(p.slug).toLowerCase()] = p;
  });

  var prevLeadById = {};
  forcedData.leads.concat(forcedData.leads_landing_pages || []).forEach(function(l) {
    if (l && l.id) prevLeadById[String(l.id)] = l;
  });

  var prevSurveyById = {};
  (Array.isArray(forcedData.surveys) ? forcedData.surveys : []).forEach(function(sv) {
    if (sv && sv.id) prevSurveyById[String(sv.id)] = sv;
  });

  var prevAgEventById = {};
  (Array.isArray(forcedData.agendaEvents) ? forcedData.agendaEvents : []).forEach(function(ev) {
    if (ev && ev.id_evento) prevAgEventById[String(ev.id_evento)] = ev;
  });

  var prevAgBookingById = {};
  (Array.isArray(forcedData.agendaBookings) ? forcedData.agendaBookings : []).forEach(function(bk) {
    if (bk && bk.id_agendamento) prevAgBookingById[String(bk.id_agendamento)] = bk;
  });

  if (authoritative) {
    forcedData.deletedLpIds = [];
  }

  var allSheets = ss.getSheets();
  var hasLpTab = false;
  var hasAnyLeadsTab = false;
  var hasUsersTab = false;
  var hasProductsTab = false;
  var hasSurveysTab = false;
  var hasTasksTab = false;
  var hasInvTab = false;
  var hasResponsesTab = false;
  var hasPlaybooksTab = false;
  var hasHistTab = false;
  var hasAgEventsTab = false;
  var hasAgBookingsTab = false;
  var hasAgWaitTab = false;
  var hasAgGoalsTab = false;
  var hasAgSchedulesTab = false;
  var hasAgFieldsTab = false;
  var hasAgBlocksTab = false;
  var hasAgResponsesTab = false;
  var hasAgCustomItemsTab = false;
  var hasObjectionsTab = false;
  var hasAutomationsTab = false;
  var hasHandoffTab = false;
  var hasWorkflowsTab = false;
  var hasAutLogsTab = false;
  var hasCompanyTab = false;

  var sheetLpsRecovered = [];
  var recoveredHandoff = [];
  var recoveredWorkflows = [];
  var recoveredAutLogs = [];
  var recoveredCompany = null;
  var recoveredLeadsMap = {};
  var recoveredLeadsList = [];
  var recoveredUsers = [];
  var recoveredProducts = [];
  var recoveredSurveys = [];
  var recoveredTasks = [];
  var recoveredInvestments = [];
  var recoveredResponses = [];
  var recoveredPlaybooks = [];
  var recoveredHist = [];
  var recoveredAgEvents = [];
  var recoveredAgBookings = [];
  var recoveredAgWait = [];
  var recoveredAgGoals = [];
  var recoveredAgSchedules = [];
  var recoveredAgFields = [];
  var recoveredAgBlocks = [];
  var recoveredAgResponses = [];
  var recoveredAgCustomItems = [];
  var recoveredObjections = [];
  var recoveredAutomations = [];

  function pushOrMergeRecoveredLead(leadObj) {
    if (!leadObj || !leadObj.id) return;
    var lid = String(leadObj.id);
    if (recoveredLeadsMap[lid]) {
      var cur = recoveredLeadsMap[lid];
      recoveredLeadsMap[lid] = Object.assign({}, cur, leadObj, {
        name: (leadObj.name && leadObj.name !== "Lead Planilha") ? leadObj.name : cur.name,
        email: leadObj.email || cur.email || "",
        whatsapp: leadObj.whatsapp || cur.whatsapp || "",
        company: leadObj.company || cur.company || "",
        landingPage: leadObj.landingPage || cur.landingPage || "",
        landingPageId: leadObj.landingPageId || cur.landingPageId || "",
        quizAnswers: (leadObj.quizAnswers && Object.keys(leadObj.quizAnswers).length > 0) ? leadObj.quizAnswers : (cur.quizAnswers || {}),
        utms: (leadObj.utms && Object.keys(leadObj.utms).length > 0) ? leadObj.utms : (cur.utms || {})
      });
      for (var ri = 0; ri < recoveredLeadsList.length; ri++) {
        if (recoveredLeadsList[ri] && String(recoveredLeadsList[ri].id) === lid) {
          recoveredLeadsList[ri] = recoveredLeadsMap[lid];
          break;
        }
      }
    } else {
      var prevMeta = prevLeadById[lid] || null;
      var enriched = prevMeta ? Object.assign({}, prevMeta, leadObj) : leadObj;
      recoveredLeadsMap[lid] = enriched;
      recoveredLeadsList.push(enriched);
    }
  }

  for (var sIdx = 0; sIdx < allSheets.length; sIdx++) {
    var curSheet = allSheets[sIdx];
    var sName = curSheet.getName();
    var sNameNorm = normH(sName);
    var sValues = curSheet.getDataRange().getValues();
    var headerRow = (sValues && sValues.length > 0) ? (sValues[0] || []) : [];
    var headersNorm = headerRow.map(normH);

    // Landing Pages (aba principal — leitura direta na mesma passada)
    if (sNameNorm.indexOf("lead") === -1 && (sNameNorm.indexOf("landing") !== -1 || sNameNorm.indexOf("pagina") !== -1 || sNameNorm === "lps")) {
      hasLpTab = true;
      var parsedTabLps = parseLandingPagesFromValues(sValues);
      for (var lpt = 0; lpt < parsedTabLps.length; lpt++) {
        sheetLpsRecovered.push(parsedTabLps[lpt]);
      }
      continue;
    }

    // Aba Leads_LandingPages (leads capturados via LP)
    if (sNameNorm === "leads_landingpages" || (sNameNorm.indexOf("lead") !== -1 && sNameNorm.indexOf("landing") !== -1)) {
      hasAnyLeadsTab = true;
      if (!sValues || sValues.length < 2) continue;
      var cDataLp = indexOfAnyHeader(headersNorm, ["data / hora", "data/hora", "data cadastro", "data"]);
      if (cDataLp === -1) cDataLp = 0;
      var cIdLp = indexOfAnyHeader(headersNorm, ["id lead", "id"]);
      if (cIdLp === -1) cIdLp = 1;
      var cTitleLp = indexOfAnyHeader(headersNorm, ["landing page (titulo)", "landing page", "pagina"]);
      if (cTitleLp === -1) cTitleLp = 2;
      var cLpIdRef = indexOfAnyHeader(headersNorm, ["id landing page", "id lp", "pageid"]);
      if (cLpIdRef === -1) cLpIdRef = 3;
      var cNomeLp = indexOfAnyHeader(headersNorm, ["nome", "nome completo", "lead"]);
      if (cNomeLp === -1) cNomeLp = 4;
      var cWhatsLp = indexOfAnyHeader(headersNorm, ["whatsapp", "telefone", "celular", "fone"]);
      if (cWhatsLp === -1) cWhatsLp = 5;
      var cEmailLp = indexOfAnyHeader(headersNorm, ["e-mail", "email", "mail"]);
      if (cEmailLp === -1) cEmailLp = 6;
      var cEmpLp = indexOfAnyHeader(headersNorm, ["empresa", "negocio", "company"]);
      if (cEmpLp === -1) cEmpLp = 7;
      var cOrigLp = indexOfAnyHeader(headersNorm, ["origem", "canal", "source"]);
      if (cOrigLp === -1) cOrigLp = 8;
      var cUtmSrc = indexOfAnyHeader(headersNorm, ["utm source", "utm_source"]);
      if (cUtmSrc === -1) cUtmSrc = 9;
      var cUtmMed = indexOfAnyHeader(headersNorm, ["utm medium", "utm_medium"]);
      if (cUtmMed === -1) cUtmMed = 10;
      var cUtmCamp = indexOfAnyHeader(headersNorm, ["utm campaign", "utm_campaign"]);
      if (cUtmCamp === -1) cUtmCamp = 11;
      var cQuizLp = indexOfAnyHeader(headersNorm, ["respostas / quiz", "respostas", "quiz"]);
      if (cQuizLp === -1) cQuizLp = 12;

      for (var lpi = 1; lpi < sValues.length; lpi++) {
        var lpr = sValues[lpi];
        if (!rowHasAnyContent(lpr)) continue;
        var lpLeadId = String(lpr[cIdLp] || ("lead_lp_" + lpi)).trim();
        var lpLeadName = String(lpr[cNomeLp] || "").trim();
        var lpPageTitle = String(lpr[cTitleLp] || "Landing Page").trim();
        var lpPageId = String(lpr[cLpIdRef] || "").trim();
        var parsedQuiz = {};
        if (lpr[cQuizLp]) {
          try { parsedQuiz = JSON.parse(String(lpr[cQuizLp])); } catch (eQ) {}
        }
        pushOrMergeRecoveredLead({
          id: lpLeadId,
          name: lpLeadName || String(lpr[cEmpLp] || "Lead Planilha").trim(),
          company: String(lpr[cEmpLp] || (lpLeadName ? lpLeadName + " (LP: " + lpPageTitle + ")" : "Empresa")).trim(),
          email: String(lpr[cEmailLp] || "").trim(),
          whatsapp: String(lpr[cWhatsLp] || "").trim(),
          value: 0,
          stage: "Leads",
          owner: "Inbound LP",
          pipelineId: "prospection",
          temperature: "Quente",
          source: String(lpr[cOrigLp] || ("LP: " + lpPageTitle)).trim(),
          landingPage: lpPageTitle,
          landingPageId: lpPageId,
          pageId: lpPageId,
          pageTitle: lpPageTitle,
          score: 85,
          tags: ["inbound", "landing-page"],
          quizAnswers: parsedQuiz,
          utms: {
            utm_source: String(lpr[cUtmSrc] || "").trim(),
            utm_medium: String(lpr[cUtmMed] || "").trim(),
            utm_campaign: String(lpr[cUtmCamp] || "").trim()
          },
          createdAt: parseFlexibleSheetDate(lpr[cDataLp]),
          lastInteraction: "Sincronizado do Sheets [" + sName + "]"
        });
      }
      continue;
    }

    // Leads (aba principal Leads, leadtest e quaisquer outras abas de leads)
    var isTestLeadSheet = (sNameNorm === "leadtest" || sNameNorm.indexOf("test") !== -1);
    var isLeadSheet = (sNameNorm === "leads" || sNameNorm === "leadtest" || (sNameNorm.indexOf("lead") !== -1 && sNameNorm.indexOf("landing") === -1));
    if (isLeadSheet) {
      hasAnyLeadsTab = true;
      if (!sValues || sValues.length < 2) continue;

      if (isTestLeadSheet) {
        var cTData = indexOfAnyHeader(headersNorm, ["data / hora", "data/hora", "data"]);
        if (cTData === -1) cTData = 0;
        var cTId = indexOfAnyHeader(headersNorm, ["id lead", "id"]);
        if (cTId === -1) cTId = 1;
        var cTLpTitle = indexOfAnyHeader(headersNorm, ["landing page (titulo)", "landing page", "pagina"]);
        if (cTLpTitle === -1) cTLpTitle = 2;
        var cTLpId = indexOfAnyHeader(headersNorm, ["id landing page", "id lp"]);
        if (cTLpId === -1) cTLpId = 3;
        var cTNome = indexOfAnyHeader(headersNorm, ["nome", "nome completo"]);
        if (cTNome === -1) cTNome = 4;
        var cTWhats = indexOfAnyHeader(headersNorm, ["whatsapp", "telefone"]);
        if (cTWhats === -1) cTWhats = 5;
        var cTEmail = indexOfAnyHeader(headersNorm, ["e-mail", "email"]);
        if (cTEmail === -1) cTEmail = 6;
        var cTEmp = indexOfAnyHeader(headersNorm, ["empresa"]);
        if (cTEmp === -1) cTEmp = 7;

        for (var lti = 1; lti < sValues.length; lti++) {
          var ltr = sValues[lti];
          if (!rowHasAnyContent(ltr)) continue;
          var ltId = String(ltr[cTId] || ("leadtest_" + lti)).trim();
          var ltName = String(ltr[cTNome] || "").trim();
          var ltPage = String(ltr[cTLpTitle] || "Landing Page").trim();
          pushOrMergeRecoveredLead({
            id: ltId,
            name: ltName || "Lead Teste",
            company: String(ltr[cTEmp] || (ltName ? ltName + " (Teste)" : "Teste")).trim(),
            email: String(ltr[cTEmail] || "").trim(),
            whatsapp: String(ltr[cTWhats] || "").trim(),
            value: 0,
            stage: "Leads",
            owner: "Inbound Teste",
            pipelineId: "prospection",
            temperature: "Frio",
            classification: "Lead Teste",
            isTest: true,
            landingPage: ltPage,
            landingPageId: String(ltr[cTLpId] || "").trim(),
            source: "Modo Teste LP",
            score: 10,
            tags: ["leadtest", "teste"],
            createdAt: parseFlexibleSheetDate(ltr[cTData]),
            lastInteraction: "Lead Teste sincronizado do Sheets [" + sName + "]"
          });
        }
        continue;
      }

      var cId = indexOfAnyHeader(headersNorm, ["id", "id lead", "lead id"]);
      if (cId === -1) cId = 0;
      var cNome = indexOfAnyHeader(headersNorm, ["nome", "nome completo", "lead", "cliente", "name"]);
      if (cNome === -1) cNome = 1;
      var cEmpresa = indexOfAnyHeader(headersNorm, ["empresa", "negocio", "company"]);
      if (cEmpresa === -1) cEmpresa = 2;
      var cEmail = indexOfAnyHeader(headersNorm, ["email", "e-mail", "mail"]);
      if (cEmail === -1) cEmail = 3;
      var cWhats = indexOfAnyHeader(headersNorm, ["whatsapp", "telefone", "celular", "fone", "phone", "contato"]);
      if (cWhats === -1) cWhats = 4;
      var cValor = indexOfAnyHeader(headersNorm, ["valor", "valor estimado", "receita", "value", "ticket"]);
      if (cValor === -1) cValor = 5;
      var cEtapa = indexOfAnyHeader(headersNorm, ["fase / etapa", "fase/etapa", "etapa", "fase", "estagio", "stage", "status"]);
      if (cEtapa === -1) cEtapa = 6;
      var cResp = indexOfAnyHeader(headersNorm, ["responsavel", "vendedor", "sdr", "closer", "owner", "atendente"]);
      if (cResp === -1) cResp = 7;
      var cTemp = indexOfAnyHeader(headersNorm, ["temperatura", "temp", "temperature"]);
      if (cTemp === -1) cTemp = 8;
      var cOrigem = indexOfAnyHeader(headersNorm, ["origem", "canal", "source", "utm_source"]);
      if (cOrigem === -1) cOrigem = 9;
      var cScore = indexOfAnyHeader(headersNorm, ["score", "pontuacao"]);
      if (cScore === -1) cScore = 10;
      var cTags = indexOfAnyHeader(headersNorm, ["tags", "etiquetas"]);
      if (cTags === -1) cTags = 11;
      var cData = indexOfAnyHeader(headersNorm, ["data cadastro", "data / hora", "data/hora", "data criacao", "data", "created_at", "criado em"]);
      if (cData === -1) cData = 12;
      var cUltInt = indexOfAnyHeader(headersNorm, ["ultima interacao", "observacoes", "notas", "lastinteraction"]);
      if (cUltInt === -1) cUltInt = 13;
      var cPipeId = indexOfAnyHeader(headersNorm, ["id pipeline", "pipeline", "funil", "pipelineid"]);
      if (cPipeId === -1) cPipeId = 14;
      var cMov = indexOfAnyHeader(headersNorm, ["data movimentacao", "data transferencia", "movimentacao", "atualizado em"]);
      if (cMov === -1) cMov = 15;

      for (var fli = 1; fli < sValues.length; fli++) {
        var flr = sValues[fli];
        if (!rowHasAnyContent(flr)) continue;
        var fId = String(flr[cId] || ("lead_" + sNameNorm + "_" + fli)).trim();
        var fName = String(flr[cNome] || "").trim();
        pushOrMergeRecoveredLead({
          id: fId,
          name: fName || String(flr[cEmpresa] || "Lead Planilha").trim(),
          company: String(flr[cEmpresa] || (fName ? fName + " (" + sName + ")" : "Empresa")).trim(),
          email: String(flr[cEmail] || "").trim(),
          whatsapp: String(flr[cWhats] || "").trim(),
          value: Number(String(flr[cValor] || "0").replace(/[^0-9.,-]/g, "").replace(",", ".")) || 0,
          stage: String(flr[cEtapa] || "Leads").trim(),
          owner: String(flr[cResp] || "").trim(),
          temperature: String(flr[cTemp] || "Quente").trim(),
          source: String(flr[cOrigem] || sName).trim(),
          score: Number(flr[cScore]) || 85,
          tags: flr[cTags] ? String(flr[cTags]).split(",").map(function(t){ return t.trim(); }).filter(Boolean) : [sName],
          createdAt: parseFlexibleSheetDate(flr[cData]),
          lastInteraction: String(flr[cUltInt] || ("Sincronizado do Sheets [" + sName + "]")).trim(),
          pipelineId: String(flr[cPipeId] || "prospection").trim() || "prospection",
          dataMovimentacao: flr[cMov] ? parseFlexibleSheetDate(flr[cMov]) : ""
        });
      }
      continue;
    }

    // Usuarios
    if (sNameNorm === "usuarios") {
      hasUsersTab = true;
      if (!sValues || sValues.length < 2) continue;
      var uKeys = {};
      for (var ui = 1; ui < sValues.length; ui++) {
        var ur = sValues[ui];
        if (!rowHasAnyContent(ur)) continue;
        var uEmail = String(ur[2] || "").trim();
        if (!uEmail || uKeys[uEmail.toLowerCase()]) continue;
        uKeys[uEmail.toLowerCase()] = true;
        recoveredUsers.push({
          id: String(ur[0] || ("user_" + ui)),
          name: String(ur[1] || "Usuário"),
          email: uEmail,
          role: String(ur[3] || "Seller"),
          status: String(ur[4] || "Ativo"),
          contact: String(ur[5] || ""),
          createdAt: String(ur[6] || new Date().toISOString())
        });
      }
      continue;
    }

    // Produtos
    if (sNameNorm === "produtos") {
      hasProductsTab = true;
      if (!sValues || sValues.length < 2) continue;
      var pKeys = {};
      for (var pi = 1; pi < sValues.length; pi++) {
        var pr = sValues[pi];
        if (!rowHasAnyContent(pr)) continue;
        var prId = String(pr[0] || ("prod_" + pi));
        if (!pr[1] || pKeys[prId]) continue;
        pKeys[prId] = true;
        recoveredProducts.push({
          id: prId,
          name: String(pr[1] || ""),
          category: String(pr[2] || "Geral"),
          costPrice: Number(pr[3]) || 0,
          salePrice: Number(pr[4]) || 0,
          recurring: String(pr[5] || "").toLowerCase() === "sim",
          recurrenceMonths: Number(pr[6]) || 12,
          strategy: String(pr[7] || "Nenhuma")
        });
      }
      continue;
    }

    // Diagnosticos_Surveys (preserva perguntas do JSON quando já existentes)
    if (sNameNorm.indexOf("diagnosticos") !== -1 || sNameNorm.indexOf("surveys") !== -1) {
      hasSurveysTab = true;
      if (!sValues || sValues.length < 2) continue;
      var svKeys = {};
      for (var svi = 1; svi < sValues.length; svi++) {
        var svr = sValues[svi];
        if (!rowHasAnyContent(svr)) continue;
        var svId = String(svr[0] || ("srv_" + svi)).trim();
        if (!svId || svKeys[svId]) continue;
        svKeys[svId] = true;
        var prevSv = prevSurveyById[svId] || {};
        recoveredSurveys.push(Object.assign({}, prevSv, {
          id: svId,
          name: String(svr[1] || prevSv.name || "Pesquisa"),
          type: String(svr[2] || prevSv.type || "individual"),
          purpose: String(svr[3] || prevSv.purpose || "min"),
          visits: Number(svr[4]) || 0,
          completions: Number(svr[5]) || 0,
          status: String(svr[6] || prevSv.status || "active"),
          questions: Array.isArray(prevSv.questions) ? prevSv.questions : [],
          createdAt: String(svr[8] || prevSv.createdAt || new Date().toISOString())
        }));
      }
      continue;
    }

    // Respostas_Gerais (respostas de pesquisas - 11 colunas padronizadas)
    if (sNameNorm === "respostas_gerais" || sNameNorm.indexOf("respostas") !== -1) {
      if (sNameNorm === "agenda_respostas") {
        hasAgResponsesTab = true;
        if (!sValues || sValues.length < 2) continue;
        for (var ari = 1; ari < sValues.length; ari++) {
          var arr = sValues[ari];
          if (!rowHasAnyContent(arr)) continue;
          recoveredAgResponses.push({
            id_resposta: String(arr[0] || ("agresp_" + ari)),
            id_agendamento: String(arr[1] || ""),
            id_campo: String(arr[2] || ""),
            nome_campo: String(arr[3] || ""),
            valor_resposta: String(arr[4] || ""),
            criado_em: String(arr[5] || "")
          });
        }
        continue;
      }
      hasResponsesTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var rpi = 1; rpi < sValues.length; rpi++) {
        var rpr = sValues[rpi];
        if (!rowHasAnyContent(rpr)) continue;
        var parsedAns = {};
        var rawAnsCol = (rpr.length > 10 && rpr[10]) ? rpr[10] : ((typeof rpr[8] === "string" && String(rpr[8]).trim().charAt(0) === "{") ? rpr[8] : "");
        if (rawAnsCol) {
          try { parsedAns = JSON.parse(String(rawAnsCol)); } catch (eRa) {}
        }
        var col3Str = String(rpr[3] || "").trim();
        var col2Str = String(rpr[2] || "").trim();
        var isNewSchema = rpr.length >= 10 || !isNaN(Number(rpr[8]));
        recoveredResponses.push({
          id: String(rpr[1] || ("resp_" + rpi)),
          surveyId: isNewSchema ? col3Str : col2Str,
          survey_id: isNewSchema ? col3Str : col2Str,
          surveyName: isNewSchema ? col2Str : col3Str,
          leadName: String(rpr[4] || ""),
          leadWhatsApp: String(rpr[5] || ""),
          leadEmail: String(rpr[6] || ""),
          leadCompany: isNewSchema ? String(rpr[7] || "") : "",
          score: isNewSchema ? (Number(rpr[8]) || 0) : 0,
          temperature: isNewSchema ? String(rpr[9] || "") : "",
          minScore: isNewSchema ? String(rpr[9] || "") : String(rpr[7] || ""),
          answers: parsedAns,
          createdAt: parseFlexibleSheetDate(rpr[0]),
          completedAt: parseFlexibleSheetDate(rpr[0])
        });
      }
      continue;
    }

    // Tarefas
    if (sNameNorm.indexOf("tarefas") === 0) {
      hasTasksTab = true;
      if (!sValues || sValues.length < 2) continue;
      var tKeys = {};
      for (var tki = 1; tki < sValues.length; tki++) {
        var tkr = sValues[tki];
        if (!rowHasAnyContent(tkr)) continue;
        var tkId = String(tkr[0] || ("task_" + tki));
        if (!tkr[1] || tKeys[tkId]) continue;
        tKeys[tkId] = true;
        recoveredTasks.push({
          id: tkId,
          title: String(tkr[1] || ""),
          lead: String(tkr[2] || ""),
          owners: tkr[3] ? String(tkr[3]).split(",").map(function(x){ return x.trim(); }).filter(Boolean) : [],
          due: String(tkr[4] || ""),
          priority: String(tkr[5] || "media"),
          done: String(tkr[6] || "").toLowerCase() === "sim",
          createdAt: String(tkr[7] || new Date().toISOString())
        });
      }
      continue;
    }

    // Investimentos Marketing
    if (sNameNorm.indexOf("investimentos") !== -1) {
      hasInvTab = true;
      if (!sValues || sValues.length < 2) continue;
      var iKeys = {};
      for (var ii = 1; ii < sValues.length; ii++) {
        var ir = sValues[ii];
        if (!rowHasAnyContent(ir)) continue;
        var iId = String(ir[0] || ("inv_" + ii));
        if (!ir[1] || iKeys[iId]) continue;
        iKeys[iId] = true;
        recoveredInvestments.push({
          id: iId,
          channel: String(ir[1] || "Meta Ads"),
          amount: Number(ir[2]) || 0,
          start_date: String(ir[3] || ""),
          end_date: String(ir[4] || ""),
          landing_page_id: String(ir[5] || ""),
          description: String(ir[6] || ""),
          createdAt: String(ir[7] || new Date().toISOString())
        });
      }
      continue;
    }

    // Playbooks
    if (sNameNorm === "playbooks") {
      hasPlaybooksTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var pbi = 1; pbi < sValues.length; pbi++) {
        var pbr = sValues[pbi];
        if (!rowHasAnyContent(pbr)) continue;
        var pbStages = [];
        var pbQuestions = [];
        try { if (pbr[3]) pbStages = JSON.parse(String(pbr[3])); } catch (ePbS) {}
        try { if (pbr[4]) pbQuestions = JSON.parse(String(pbr[4])); } catch (ePbQ) {}
        recoveredPlaybooks.push({
          id: String(pbr[0] || ("pb_" + pbi)),
          title: String(pbr[1] || "Playbook"),
          name: String(pbr[1] || "Playbook"),
          type: String(pbr[2] || "Geral"),
          stages: Array.isArray(pbStages) ? pbStages : [],
          questions: Array.isArray(pbQuestions) ? pbQuestions : [],
          successCriteria: String(pbr[5] || ""),
          createdAt: String(pbr[6] || ""),
          updatedAt: String(pbr[7] || "")
        });
      }
      continue;
    }

    // Historico_Pipeline
    if (sNameNorm === "historico_pipeline") {
      hasHistTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var hi = 1; hi < sValues.length; hi++) {
        var hr = sValues[hi];
        if (!rowHasAnyContent(hr)) continue;
        recoveredHist.push({
          id: String(hr[0] || ("hist_" + hi)),
          leadId: String(hr[1] || ""),
          leadName: String(hr[2] || ""),
          previousPipelineName: String(hr[3] || ""),
          previousStage: String(hr[4] || ""),
          newPipelineName: String(hr[5] || ""),
          newStage: String(hr[6] || ""),
          previousOwner: String(hr[7] || ""),
          newOwner: String(hr[8] || ""),
          movementType: String(hr[9] || ""),
          user: String(hr[10] || ""),
          timestamp: String(hr[11] || ""),
          note: String(hr[12] || "")
        });
      }
      continue;
    }

    // Agenda_Eventos
    if (sNameNorm === "agenda_eventos") {
      hasAgEventsTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var aei = 1; aei < sValues.length; aei++) {
        var aer = sValues[aei];
        if (!rowHasAnyContent(aer)) continue;
        var evId = String(aer[0] || ("ev_" + aei)).trim();
        var prevEv = prevAgEventById[evId] || {};
        var parsedEvJson = {};
        if (aer[14]) {
          try { parsedEvJson = JSON.parse(String(aer[14])); } catch (eEvJ) {}
        }
        recoveredAgEvents.push(Object.assign({}, prevEv, parsedEvJson, {
          id_evento: evId,
          nome: String(aer[1] || parsedEvJson.nome || prevEv.nome || "Evento"),
          slug: String(aer[2] || parsedEvJson.slug || prevEv.slug || normalizeLookupSlug(aer[1] || evId)),
          tipo_evento: String(aer[3] || parsedEvJson.tipo_evento || prevEv.tipo_evento || "ONLINE"),
          local_evento: String(aer[4] || parsedEvJson.local_evento || prevEv.local_evento || ""),
          duracao_minutos: Number(aer[5]) || parsedEvJson.duracao_minutos || prevEv.duracao_minutos || 30,
          capacidade_padrao: Number(aer[6]) || parsedEvJson.capacidade_padrao || prevEv.capacidade_padrao || 1,
          status: String(aer[7] || parsedEvJson.status || prevEv.status || "PUBLICADO"),
          agenda_publica_ativa: String(aer[8] || "").toLowerCase() !== "não" && String(aer[8] || "").toLowerCase() !== "nao",
          visitas: Number(aer[9]) || parsedEvJson.visitas || prevEv.visitas || 0,
          product_id: String(aer[10] || parsedEvJson.product_id || prevEv.product_id || ""),
          criado_em: String(aer[11] || parsedEvJson.criado_em || prevEv.criado_em || new Date().toISOString()),
          produto_nome: aer[12] ? String(aer[12]) : (parsedEvJson.produto_nome || prevEv.produto_nome || ""),
          produto_valor: aer[13] !== undefined && aer[13] !== "" ? Number(aer[13]) : (parsedEvJson.produto_valor !== undefined ? parsedEvJson.produto_valor : prevEv.produto_valor)
        }));
      }
      continue;
    }

    // Agenda_Agendamentos
    if (sNameNorm === "agenda_agendamentos") {
      hasAgBookingsTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var abi = 1; abi < sValues.length; abi++) {
        var abr = sValues[abi];
        if (!rowHasAnyContent(abr)) continue;
        var bkId = String(abr[0] || ("bk_" + abi)).trim();
        var prevBk = prevAgBookingById[bkId] || {};
        var parsedBkJson = {};
        if (abr[15]) {
          try { parsedBkJson = JSON.parse(String(abr[15])); } catch (eBkJ) {}
        }
        recoveredAgBookings.push(Object.assign({}, prevBk, parsedBkJson, {
          id_agendamento: bkId,
          protocolo: String(abr[1] || parsedBkJson.protocolo || prevBk.protocolo || ""),
          evento_nome: String(abr[2] || parsedBkJson.evento_nome || prevBk.evento_nome || ""),
          lead_nome: String(abr[3] || parsedBkJson.lead_nome || prevBk.lead_nome || ""),
          lead_whatsapp: String(abr[4] || parsedBkJson.lead_whatsapp || prevBk.lead_whatsapp || ""),
          lead_email: String(abr[5] || parsedBkJson.lead_email || prevBk.lead_email || ""),
          data_agendamento: String(abr[6] || parsedBkJson.data_agendamento || prevBk.data_agendamento || ""),
          hora_inicio: String(abr[7] || parsedBkJson.hora_inicio || prevBk.hora_inicio || ""),
          hora_fim: String(abr[8] || parsedBkJson.hora_fim || prevBk.hora_fim || ""),
          status: String(abr[9] || parsedBkJson.status || prevBk.status || "CONFIRMADO"),
          origem: String(abr[10] || parsedBkJson.origem || prevBk.origem || "PUBLICO"),
          responsavel_nome: String(abr[11] || parsedBkJson.responsavel_nome || prevBk.responsavel_nome || ""),
          id_lead: String(abr[12] || parsedBkJson.id_lead || prevBk.id_lead || ""),
          criado_em: String(abr[13] || parsedBkJson.criado_em || prevBk.criado_em || new Date().toISOString()),
          tipo_atendimento: abr[14] ? String(abr[14]) : (parsedBkJson.tipo_atendimento || prevBk.tipo_atendimento || "NORMAL")
        }));
      }
      continue;
    }

    // Agenda_Horarios
    if (sNameNorm === "agenda_horarios") {
      hasAgSchedulesTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var ahi = 1; ahi < sValues.length; ahi++) {
        var ahr = sValues[ahi];
        if (!rowHasAnyContent(ahr)) continue;
        var schJson = {};
        if (ahr[6]) {
          try { schJson = JSON.parse(String(ahr[6])); } catch (eSchJ) {}
        }
        recoveredAgSchedules.push(Object.assign({}, schJson, {
          id_horario: String(ahr[0] || ("sch_" + ahi)),
          id_evento: String(ahr[1] || schJson.id_evento || ""),
          hora_inicio: String(ahr[2] || schJson.hora_inicio || ""),
          hora_fim: String(ahr[3] || schJson.hora_fim || ""),
          capacidade: Number(ahr[4]) || schJson.capacidade || 1,
          ativo: String(ahr[5] || "").toLowerCase() !== "não" && String(ahr[5] || "").toLowerCase() !== "nao"
        }));
      }
      continue;
    }

    // Agenda_Campos_Formulario
    if (sNameNorm === "agenda_campos_formulario") {
      hasAgFieldsTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var afi = 1; afi < sValues.length; afi++) {
        var afr = sValues[afi];
        if (!rowHasAnyContent(afr)) continue;
        var fldJson = {};
        if (afr[6]) {
          try { fldJson = JSON.parse(String(afr[6])); } catch (eFldJ) {}
        }
        recoveredAgFields.push(Object.assign({}, fldJson, {
          id_campo: String(afr[0] || ("fld_" + afi)),
          id_evento: String(afr[1] || fldJson.id_evento || ""),
          nome_campo: String(afr[2] || fldJson.nome_campo || ""),
          tipo_campo: String(afr[3] || fldJson.tipo_campo || "TEXTO"),
          obrigatorio: String(afr[4] || "").toLowerCase() === "sim",
          ordem: Number(afr[5]) || fldJson.ordem || afi
        }));
      }
      continue;
    }

    // Agenda_Bloqueios
    if (sNameNorm === "agenda_bloqueios") {
      hasAgBlocksTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var abli = 1; abli < sValues.length; abli++) {
        var ablr = sValues[abli];
        if (!rowHasAnyContent(ablr)) continue;
        recoveredAgBlocks.push({
          id_bloqueio: String(ablr[0] || ("blk_" + abli)),
          id_evento: String(ablr[1] || ""),
          data_bloqueio: String(ablr[2] || ""),
          hora_inicio: String(ablr[3] || ""),
          hora_fim: String(ablr[4] || ""),
          motivo: String(ablr[5] || "")
        });
      }
      continue;
    }

    // Agenda_Itens_Customizados
    if (sNameNorm === "agenda_itens_customizados") {
      hasAgCustomItemsTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var aci = 1; aci < sValues.length; aci++) {
        var acr = sValues[aci];
        if (!rowHasAnyContent(acr)) continue;
        var customJson = {};
        if (acr[3]) {
          try { customJson = JSON.parse(String(acr[3])); } catch (eCuJ) {}
        }
        recoveredAgCustomItems.push(Object.assign({}, customJson, {
          id: String(acr[0] || ("cit_" + aci)),
          id_evento: String(acr[1] || customJson.id_evento || ""),
          nome: String(acr[2] || customJson.nome || "")
        }));
      }
      continue;
    }

    // Objecoes
    if (sNameNorm === "objecoes") {
      hasObjectionsTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var obi = 1; obi < sValues.length; obi++) {
        var obr = sValues[obi];
        if (!rowHasAnyContent(obr)) continue;
        recoveredObjections.push({
          id: String(obr[0] || ("obj_" + obi)),
          title: String(obr[1] || ""),
          category: String(obr[2] || "Geral"),
          response: String(obr[3] || ""),
          createdAt: String(obr[4] || "")
        });
      }
      continue;
    }

    // Automacoes
    if (sNameNorm === "automacoes") {
      hasAutomationsTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var aui = 1; aui < sValues.length; aui++) {
        var aur = sValues[aui];
        if (!rowHasAnyContent(aur)) continue;
        var autJson = {};
        if (aur[5]) {
          try { autJson = JSON.parse(String(aur[5])); } catch (eAuJ) {}
        }
        recoveredAutomations.push(Object.assign({}, autJson, {
          id: String(aur[0] || ("aut_" + aui)),
          name: String(aur[1] || autJson.name || "Automação"),
          category: String(aur[2] || autJson.category || "Geral"),
          active: String(aur[3] || "").toLowerCase() === "sim",
          runs: Number(aur[4]) || autJson.runs || 0
        }));
      }
      continue;
    }

    // Agenda_Lista_Espera
    if (sNameNorm === "agenda_lista_espera") {
      hasAgWaitTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var awi = 1; awi < sValues.length; awi++) {
        var awr = sValues[awi];
        if (!rowHasAnyContent(awr)) continue;
        recoveredAgWait.push({
          id_espera: String(awr[0] || ("wait_" + awi)),
          evento_nome: String(awr[1] || ""),
          nome: String(awr[2] || ""),
          whatsapp: String(awr[3] || ""),
          email: String(awr[4] || ""),
          local: String(awr[5] || ""),
          observacoes: String(awr[6] || ""),
          id_lead: String(awr[7] || ""),
          criado_em: String(awr[8] || new Date().toISOString())
        });
      }
      continue;
    }

    // Agenda_Metas
    if (sNameNorm === "agenda_metas") {
      hasAgGoalsTab = true;
      if (!sValues || sValues.length < 2) continue;
      for (var agi = 1; agi < sValues.length; agi++) {
        var agr = sValues[agi];
        if (!rowHasAnyContent(agr)) continue;
        recoveredAgGoals.push({
          id_meta: String(agr[0] || ("MET-" + agi)),
          titulo: String(agr[1] || "Meta"),
          tipo: String(agr[2] || "EVENTO"),
          responsavel_id: String(agr[3] || "GERAL"),
          id_evento: String(agr[4] || ""),
          periodo: String(agr[5] || ""),
          meta_alvo: Number(agr[6]) || 0,
          meta_visitas: Number(agr[7]) || 0,
          meta_leads: Number(agr[8]) || 0,
          meta_conversao: Number(agr[9]) || 0,
          valor_manual: Number(agr[10]) || 0,
          criado_em: String(agr[11] || new Date().toISOString())
        });
      }
      continue;
    }

    if (sNorm === "regras_handoff") {
      hasHandoffTab = true;
      for (var hr = 1; hr < rows.length; hr++) {
        var hrow = rows[hr];
        if (!hrow[0] && !hrow[1]) continue;
        try {
          if (hrow[6]) { recoveredHandoff.push(JSON.parse(String(hrow[6]))); continue; }
        } catch (eHr) {}
        recoveredHandoff.push({
          id: String(hrow[0] || ""),
          name: String(hrow[1] || ""),
          sourcePipelineId: String(hrow[2] || ""),
          sourceStage: String(hrow[3] || ""),
          targetPipelineId: String(hrow[4] || ""),
          targetStage: String(hrow[5] || "Leads"),
          active: String(hrow[7] || "Sim") !== "Não"
        });
      }
      continue;
    }

    if (sNorm === "workflows_etapas") {
      hasWorkflowsTab = true;
      for (var wr = 1; wr < rows.length; wr++) {
        var wrow = rows[wr];
        if (!wrow[0] && !wrow[1]) continue;
        try {
          if (wrow[2]) recoveredWorkflows.push(JSON.parse(String(wrow[2])));
        } catch (eWr) {}
      }
      continue;
    }

    if (sNorm === "logs_automacao") {
      hasAutLogsTab = true;
      for (var alr = 1; alr < rows.length; alr++) {
        var alrow = rows[alr];
        if (!alrow[0] && !alrow[4]) continue;
        recoveredAutLogs.push({
          id: String(alrow[0] || ""),
          timestamp: String(alrow[1] || ""),
          automationId: Number(alrow[2] || 0),
          targetId: String(alrow[3] || ""),
          targetName: String(alrow[4] || ""),
          action: String(alrow[5] || ""),
          result: String(alrow[6] || "sucesso"),
          durationMs: Number(alrow[7] || 0),
          error: alrow[8] ? String(alrow[8]) : undefined
        });
      }
      continue;
    }

    if (sNorm === "config_empresa") {
      hasCompanyTab = true;
      if (rows.length > 1 && rows[1][1]) {
        try { recoveredCompany = JSON.parse(String(rows[1][1])); } catch (eCfgR) {}
      }
      continue;
    }
  }

  // Reconciliação das Landing Pages (autoritativa quando authoritative=true, sem reler o Sheets!)
  if (hasLpTab) {
    var enrichedSheetLps = sheetLpsRecovered.map(function(sLp) {
      var prevMatch = (sLp.id && prevLpById[String(sLp.id)]) || (sLp.slug && prevLpBySlug[String(sLp.slug).toLowerCase()]) || null;
      if (!prevMatch && folder && sLp.id) {
        prevMatch = readLpFileFromDrive(folder, sLp.id, sLp.id);
      }
      return prevMatch ? mergeSingleLandingPageCandidate(sLp, prevMatch) : sLp;
    });

    if (authoritative) {
      forcedData.landingPages = enrichedSheetLps;
      var keptLpIdSet = {};
      var keptLpSlugSet = {};
      enrichedSheetLps.forEach(function(lp) {
        if (lp && lp.id) keptLpIdSet[String(lp.id)] = true;
        if (lp && lp.slug) keptLpSlugSet[String(lp.slug).toLowerCase()] = true;
      });
      if (forcedData.activePreviewPage) {
        var apId = String(forcedData.activePreviewPage.id || "");
        var apSlug = String(forcedData.activePreviewPage.slug || "").toLowerCase();
        if (!keptLpIdSet[apId] && (!apSlug || !keptLpSlugSet[apSlug])) {
          forcedData.activePreviewPage = null;
        }
      }
      if (forcedData.lpAnalytics && forcedData.lpAnalytics.configsById) {
        var nextConfigs = {};
        Object.keys(forcedData.lpAnalytics.configsById).forEach(function(ck) {
          if (keptLpIdSet[ck] || keptLpSlugSet[String(ck).toLowerCase()]) {
            nextConfigs[ck] = forcedData.lpAnalytics.configsById[ck];
          }
        });
        forcedData.lpAnalytics.configsById = nextConfigs;
      }
      if (folder) {
        pruneLpFolderToIds(folder, enrichedSheetLps);
        invalidateLpCache(previousLps);
      }
    } else {
      for (var sri = 0; sri < enrichedSheetLps.length; sri++) {
        var sLpAdd = enrichedSheetLps[sri];
        var existingIndex = forcedData.landingPages.findIndex(function(p) {
          return p && (p.id === sLpAdd.id || (sLpAdd.slug && p.slug === sLpAdd.slug));
        });
        if (existingIndex !== -1) {
          forcedData.landingPages[existingIndex] = mergeSingleLandingPageCandidate(sLpAdd, forcedData.landingPages[existingIndex]);
        } else {
          forcedData.landingPages.push(sLpAdd);
        }
      }
    }
  }

  // Reconciliação de Leads (authoritative substitui leads e limpa leads_landing_pages duplicados/apagados)
  if (hasAnyLeadsTab) {
    if (authoritative) {
      forcedData.leads = recoveredLeadsList;
      forcedData.leads_landing_pages = [];
    } else {
      var existLeadIds = {};
      forcedData.leads.forEach(function(l) { if (l && l.id) existLeadIds[String(l.id)] = true; });
      recoveredLeadsList.forEach(function(rl) {
        if (!existLeadIds[String(rl.id)]) {
          existLeadIds[String(rl.id)] = true;
          forcedData.leads.push(rl);
        }
      });
    }
  }

  if (hasUsersTab) {
    if (authoritative) {
      forcedData.users = recoveredUsers;
    } else {
      if (!Array.isArray(forcedData.users)) forcedData.users = [];
      var exU = {};
      forcedData.users.forEach(function(u) { if (u && u.email) exU[String(u.email).toLowerCase()] = true; });
      recoveredUsers.forEach(function(ru) { if (!exU[ru.email.toLowerCase()]) forcedData.users.push(ru); });
    }
  }

  if (hasProductsTab) {
    if (authoritative) {
      forcedData.products = recoveredProducts;
    } else {
      var exP = {};
      forcedData.products.forEach(function(p) { if (p && p.id) exP[String(p.id)] = true; });
      recoveredProducts.forEach(function(rp) { if (!exP[rp.id]) forcedData.products.push(rp); });
    }
  }

  if (hasSurveysTab) {
    if (authoritative) {
      forcedData.surveys = recoveredSurveys;
    } else {
      if (!Array.isArray(forcedData.surveys)) forcedData.surveys = [];
      var exSv = {};
      forcedData.surveys.forEach(function(sv) { if (sv && sv.id) exSv[String(sv.id)] = true; });
      recoveredSurveys.forEach(function(rsv) { if (!exSv[rsv.id]) forcedData.surveys.push(rsv); });
    }
  }

  if (hasResponsesTab && authoritative) {
    forcedData.surveyResponses = recoveredResponses;
  }

  if (hasTasksTab) {
    if (authoritative) {
      forcedData.tasks = recoveredTasks;
    } else {
      if (!Array.isArray(forcedData.tasks)) forcedData.tasks = [];
      var exTk = {};
      forcedData.tasks.forEach(function(t) { if (t && t.id) exTk[String(t.id)] = true; });
      recoveredTasks.forEach(function(rt) { if (!exTk[rt.id]) forcedData.tasks.push(rt); });
    }
  }

  if (hasInvTab) {
    if (authoritative) {
      forcedData.marketingInvestments = recoveredInvestments;
    } else {
      if (!Array.isArray(forcedData.marketingInvestments)) forcedData.marketingInvestments = [];
      var exInv = {};
      forcedData.marketingInvestments.forEach(function(inv) { if (inv && inv.id) exInv[String(inv.id)] = true; });
      recoveredInvestments.forEach(function(rinv) { if (!exInv[rinv.id]) forcedData.marketingInvestments.push(rinv); });
    }
  }

  if (hasPlaybooksTab && authoritative) {
    forcedData.playbooks = recoveredPlaybooks;
  }

  if (hasHistTab && authoritative) {
    forcedData.historico_pipeline = recoveredHist;
  }

  if (hasAgEventsTab && authoritative) {
    forcedData.agendaEvents = recoveredAgEvents;
  }

  if (hasAgBookingsTab && authoritative) {
    forcedData.agendaBookings = recoveredAgBookings;
  }

  if (hasAgWaitTab && authoritative) {
    forcedData.agendaWaitlist = recoveredAgWait;
  }

  if (hasAgGoalsTab && authoritative) {
    forcedData.agendaGoals = recoveredAgGoals;
  }

  if (hasAgSchedulesTab && authoritative) {
    forcedData.agendaSchedules = recoveredAgSchedules;
  }

  if (hasAgFieldsTab && authoritative) {
    forcedData.agendaFormFields = recoveredAgFields;
  }

  if (hasAgBlocksTab && authoritative) {
    forcedData.agendaBlocks = recoveredAgBlocks;
  }

  if (hasAgResponsesTab && authoritative) {
    forcedData.agendaFormResponses = recoveredAgResponses;
  }

  if (hasAgCustomItemsTab && authoritative) {
    forcedData.agendaCustomItems = recoveredAgCustomItems;
  }

  if (hasObjectionsTab && authoritative) {
    forcedData.objections = recoveredObjections;
  }

  if (hasAutomationsTab && authoritative) {
    forcedData.automations = recoveredAutomations;
  }

  if (hasHandoffTab && authoritative) {
    forcedData.handoffRules = recoveredHandoff;
  }

  if (hasWorkflowsTab && authoritative) {
    forcedData.stageWorkflows = recoveredWorkflows;
  }

  if (hasAutLogsTab && authoritative) {
    forcedData.automationLogs = recoveredAutLogs;
  }

  if (hasCompanyTab && authoritative && recoveredCompany && typeof recoveredCompany === "object") {
    if (recoveredCompany.company) forcedData.company = recoveredCompany.company;
    if (recoveredCompany.workingDays) forcedData.workingDays = recoveredCompany.workingDays;
    if (recoveredCompany.holidays) forcedData.holidays = recoveredCompany.holidays;
    if (recoveredCompany.visibility) forcedData.visibility = recoveredCompany.visibility;
  }

  return forcedData;
}

// =========================================================================
// SINCRONIZAÇÃO COMPLETA DE TABELAS NO GOOGLE SHEETS (BATCH PROCESSING)
// =========================================================================
function syncDataToGoogleSheets(ss, data) {
  if (!data || typeof data !== "object") return;
  var currentYear = new Date().getFullYear();

  if (Array.isArray(data.leads)) {
    var sheetLeads = getOrCreateSheet(ss, "Leads", [
      "ID", "Nome", "Empresa", "Email", "WhatsApp", "Valor", "Fase / Etapa", "Responsável", "Temperatura", "Origem", "Score", "Tags", "Data Cadastro", "Última Interação", "ID Pipeline", "Data Movimentação"
    ]);
    var rowsLeads = data.leads.map(function(l) {
      return [
        l.id || "", l.name || "", l.company || "", l.email || "", l.whatsapp || "", l.value || 0,
        l.stage || "", l.owner || "", l.temperature || "Morno", l.source || "", l.score || 0,
        Array.isArray(l.tags) ? l.tags.join(", ") : (l.tags || ""),
        l.createdAt || l.created_at || "", l.lastInteraction || "", l.pipelineId || "prospection",
        l.dataMovimentacao || l.dataTransferencia || ""
      ];
    });
    writeRowsToSheet(sheetLeads, rowsLeads);
  }

  if (Array.isArray(data.users)) {
    var sheetUsers = getOrCreateSheet(ss, "Usuarios", [
      "ID", "Nome", "Email", "Cargo / Função", "Status", "Telefone", "Data Cadastro"
    ]);
    var rowsUsers = data.users.map(function(u) {
      return [u.id || "", u.name || "", u.email || "", u.role || "", u.status || "Ativo", u.contact || "", u.createdAt || ""];
    });
    writeRowsToSheet(sheetUsers, rowsUsers);
  }

  if (Array.isArray(data.landingPages)) {
    var lpHeaders = [
      "ID", "Nome / Título", "Slug", "Status", "Visitas", "Leads Capturados",
      "Taxa Conv (%)", "Tipo", "Nicho / Oferta", "Modelo Hero", "Tema",
      "Cor Destaque", "Survey ID", "URL Externa", "Data Criação",
      "Última Atualização", "Config JSON", "Config JSON (Cont.)", "Config JSON (Cont. 2)"
    ];
    var sheetLP = getOrCreateSheet(ss, "Landing_Pages", lpHeaders);
    var rowsLP = data.landingPages.map(function(rawLp) {
      return buildLpRowValues(rawLp);
    });
    writeRowsToSheet(sheetLP, rowsLP);
  }

  if (Array.isArray(data.surveys)) {
    var sheetSurveys = getOrCreateSheet(ss, "Diagnosticos_Surveys", [
      "ID", "Nome da Pesquisa / Diagnóstico", "Tipo", "Finalidade", "Visitas", "Respostas Concluídas", "Status", "Qtd Perguntas", "Data Criação"
    ]);
    var rowsSurveys = data.surveys.map(function(s) {
      var numQuestions = Array.isArray(s.questions) ? s.questions.length : 0;
      return [
        s.id || "", s.name || "", s.type || "individual", s.purpose || "min",
        s.visits || 0, s.completions || 0, s.status || "active", numQuestions, s.createdAt || s.created_at || ""
      ];
    });
    writeRowsToSheet(sheetSurveys, rowsSurveys);
  }

  if (Array.isArray(data.products)) {
    var sheetProd = getOrCreateSheet(ss, "Produtos", [
      "ID", "Nome do Produto", "Categoria", "Preço Custo", "Preço Venda", "Recorrência", "Meses Recorrência", "Estratégia"
    ]);
    var rowsProd = data.products.map(function(p) {
      return [
        p.id || "", p.name || "", p.category || "Geral", p.costPrice || p.cost_price || 0,
        p.salePrice || p.sale_price || 0, p.recurring ? "Sim" : "Não", p.recurrenceMonths || 12, p.strategy || "Nenhuma"
      ];
    });
    writeRowsToSheet(sheetProd, rowsProd);
  }

  if (Array.isArray(data.tasks)) {
    var sheetTasks = getOrCreateSheet(ss, "Tarefas_" + currentYear, [
      "ID", "Título", "Lead Relacionado", "Responsáveis", "Prazo", "Prioridade", "Concluído", "Data Criação"
    ]);
    var rowsTasks = data.tasks.map(function(t) {
      return [
        t.id || "", t.title || "", t.lead || "", Array.isArray(t.owners) ? t.owners.join(", ") : (t.owners || ""),
        t.due || "", t.priority || "media", t.done ? "Sim" : "Não", t.createdAt || ""
      ];
    });
    writeRowsToSheet(sheetTasks, rowsTasks);
  }

  if (Array.isArray(data.marketingInvestments) || Array.isArray(data.marketing_investments)) {
    var invData = Array.isArray(data.marketingInvestments) ? data.marketingInvestments : (Array.isArray(data.marketing_investments) ? data.marketing_investments : []);
    var sheetInv = getOrCreateSheet(ss, "Investimentos_Marketing", [
      "ID", "Canal / Mídia", "Valor Investido (R$)", "Data Início", "Data Fim", "ID Landing Page / Campanha", "Descrição / Detalhes", "Data Lançamento"
    ]);
    var rowsInv = invData.map(function(inv) {
      return [
        inv.id || "", inv.channel || "Meta Ads", Number(inv.amount || 0),
        inv.start_date || inv.startDate || "", inv.end_date || inv.endDate || "",
        inv.landing_page_id || inv.landingPageId || "", inv.description || "", inv.createdAt || inv.created_at || ""
      ];
    });
    writeRowsToSheet(sheetInv, rowsInv);
  }

  if (Array.isArray(data.playbooks)) {
    var sheetPlaybooks = getOrCreateSheet(ss, "Playbooks", [
      "ID", "Título / Nome", "Tipo / Segmento", "Etapas (JSON)", "Perguntas de Qualificação (JSON)", "Critérios de Sucesso", "Data Criação", "Última Atualização"
    ]);
    var rowsPb = data.playbooks.map(function(pb) {
      return [
        pb.id || "", pb.title || pb.name || "", pb.type || pb.category || "Geral",
        JSON.stringify(pb.stages || []), JSON.stringify(pb.questions || []),
        pb.successCriteria || "", pb.createdAt || pb.created_at || "", pb.updatedAt || pb.updated_at || ""
      ];
    });
    writeRowsToSheet(sheetPlaybooks, rowsPb);
  }

  if (Array.isArray(data.pipelines)) {
    var sheetPipes = getOrCreateSheet(ss, "Pipelines_Config", [
      "ID", "Nome do Pipeline", "Código", "Função Comercial", "Cor", "Status", "Qtd Etapas", "Etapas e SLAs (JSON)"
    ]);
    var rowsPipes = data.pipelines.map(function(p) {
      return [
        p.id || "", p.name || "", p.code || "", p.functionRole || "", p.color || "",
        p.active !== false ? "Ativo" : "Inativo", Array.isArray(p.stages) ? p.stages.length : 0, JSON.stringify(p.stages || [])
      ];
    });
    writeRowsToSheet(sheetPipes, rowsPipes);
  }

  if (Array.isArray(data.historico_pipeline) || Array.isArray(data.pipelineHistory)) {
    var histData = Array.isArray(data.historico_pipeline) ? data.historico_pipeline : (Array.isArray(data.pipelineHistory) ? data.pipelineHistory : []);
    var sheetHist = getOrCreateSheet(ss, "Historico_Pipeline", [
      "ID Histórico", "ID Lead", "Nome Lead", "Funil Anterior", "Etapa Anterior", "Novo Funil", "Nova Etapa", "Responsável Anterior", "Novo Responsável", "Tipo Movimentação", "Usuário", "Data / Hora", "Observações"
    ]);
    var rowsHist = histData.map(function(h) {
      return [
        h.id || "", h.leadId || "", h.leadName || "", h.previousPipelineName || h.previousPipelineId || "",
        h.previousStage || "", h.newPipelineName || h.newPipelineId || "", h.newStage || "",
        h.previousOwner || "", h.newOwner || "", h.movementType || "", h.user || "", h.timestamp || "", h.note || ""
      ];
    });
    writeRowsToSheet(sheetHist, rowsHist);
  }

  if (Array.isArray(data.agendaEvents)) {
    var sheetAgEvents = getOrCreateSheet(ss, "Agenda_Eventos", [
      "ID Evento", "Nome", "Slug", "Tipo", "Local", "Duração (min)", "Capacidade", "Status", "Agenda Pública", "Visitas", "Produto ID", "Criado Em", "Produto / Oferta", "Valor Total (R$)", "Config JSON"
    ]);
    var rowsAgEvents = data.agendaEvents.map(function(ev) {
      var evJson = "";
      try { evJson = JSON.stringify(ev); } catch (eEvS) {}
      return [
        ev.id_evento || "", ev.nome || "", ev.slug || "", ev.tipo_evento || "ONLINE",
        ev.local_evento || "", Number(ev.duracao_minutos || 30), Number(ev.capacidade_padrao || 1),
        ev.status || "PUBLICADO", ev.agenda_publica_ativa !== false ? "Sim" : "Não",
        Number(ev.visitas || 0), ev.product_id || "", ev.criado_em || "",
        ev.produto_nome || "", Number(ev.produto_valor || 0), evJson
      ];
    });
    writeRowsToSheet(sheetAgEvents, rowsAgEvents);
  }

  if (Array.isArray(data.agendaBookings)) {
    var sheetAgBookings = getOrCreateSheet(ss, "Agenda_Agendamentos", [
      "ID", "Protocolo", "Evento", "Participante", "WhatsApp", "Email", "Data", "Início", "Fim", "Status", "Origem", "Responsável", "ID Lead", "Criado Em", "Tipo Atendimento", "Config JSON"
    ]);
    var rowsAgBookings = data.agendaBookings.map(function(b) {
      var bkJson = "";
      try { bkJson = JSON.stringify(b); } catch (eBkS) {}
      return [
        b.id_agendamento || "", b.protocolo || "", b.evento_nome || b.id_evento || "",
        b.lead_nome || "", b.lead_whatsapp || "", b.lead_email || "",
        b.data_agendamento || "", b.hora_inicio || "", b.hora_fim || "",
        b.status || "CONFIRMADO", b.origem || "PUBLICO", b.responsavel_nome || "",
        b.id_lead || "", b.criado_em || "", b.tipo_atendimento || "NORMAL", bkJson
      ];
    });
    writeRowsToSheet(sheetAgBookings, rowsAgBookings);
  }

  if (Array.isArray(data.agendaSchedules)) {
    var sheetAgSchedules = getOrCreateSheet(ss, "Agenda_Horarios", [
      "ID Horário", "ID Evento", "Início", "Fim", "Capacidade", "Ativo", "Config JSON"
    ]);
    var rowsAgSchedules = data.agendaSchedules.map(function(sch) {
      var schStr = "";
      try { schStr = JSON.stringify(sch); } catch (eSchS) {}
      return [
        sch.id_horario || "", sch.id_evento || "", sch.hora_inicio || "", sch.hora_fim || "",
        Number(sch.capacidade || 1), sch.ativo !== false ? "Sim" : "Não", schStr
      ];
    });
    writeRowsToSheet(sheetAgSchedules, rowsAgSchedules);
  }

  if (Array.isArray(data.agendaFormFields)) {
    var sheetAgFields = getOrCreateSheet(ss, "Agenda_Campos_Formulario", [
      "ID Campo", "ID Evento", "Nome Campo", "Tipo", "Obrigatório", "Ordem", "Config JSON"
    ]);
    var rowsAgFields = data.agendaFormFields.map(function(f, idxF) {
      var fldStr = "";
      try { fldStr = JSON.stringify(f); } catch (eFldS) {}
      return [
        f.id_campo || "", f.id_evento || "", f.nome_campo || "", f.tipo_campo || "TEXTO",
        f.obrigatorio ? "Sim" : "Não", Number(f.ordem || idxF + 1), fldStr
      ];
    });
    writeRowsToSheet(sheetAgFields, rowsAgFields);
  }

  if (Array.isArray(data.agendaBlocks)) {
    var sheetAgBlocks = getOrCreateSheet(ss, "Agenda_Bloqueios", [
      "ID Bloqueio", "ID Evento", "Data", "Início", "Fim", "Motivo"
    ]);
    var rowsAgBlocks = data.agendaBlocks.map(function(bl) {
      return [
        bl.id_bloqueio || "", bl.id_evento || "", bl.data_bloqueio || "",
        bl.hora_inicio || "", bl.hora_fim || "", bl.motivo || ""
      ];
    });
    writeRowsToSheet(sheetAgBlocks, rowsAgBlocks);
  }

  if (Array.isArray(data.agendaFormResponses)) {
    var sheetAgResponses = getOrCreateSheet(ss, "Agenda_Respostas", [
      "ID Resposta", "ID Agendamento", "ID Campo", "Nome Campo", "Valor Resposta", "Criado Em"
    ]);
    var rowsAgResponses = data.agendaFormResponses.map(function(ar) {
      return [
        ar.id_resposta || "", ar.id_agendamento || "", ar.id_campo || "",
        ar.nome_campo || "", ar.valor_resposta || "", ar.criado_em || ""
      ];
    });
    writeRowsToSheet(sheetAgResponses, rowsAgResponses);
  }

  if (Array.isArray(data.agendaCustomItems)) {
    var sheetAgCustom = getOrCreateSheet(ss, "Agenda_Itens_Customizados", [
      "ID Item", "ID Evento", "Nome", "Config JSON"
    ]);
    var rowsAgCustom = data.agendaCustomItems.map(function(ci) {
      var ciStr = "";
      try { ciStr = JSON.stringify(ci); } catch (eCiS) {}
      return [
        ci.id || "", ci.id_evento || "", ci.nome || "", ciStr
      ];
    });
    writeRowsToSheet(sheetAgCustom, rowsAgCustom);
  }

  if (Array.isArray(data.agendaWaitlist)) {
    var sheetAgWait = getOrCreateSheet(ss, "Agenda_Lista_Espera", [
      "ID Espera", "Evento", "Nome", "WhatsApp", "Email", "Local", "Observações", "ID Lead", "Criado Em"
    ]);
    var rowsAgWait = data.agendaWaitlist.map(function(w) {
      return [
        w.id_espera || "", w.evento_nome || w.id_evento || "", w.nome || "",
        w.whatsapp || "", w.email || "", w.local || "", w.observacoes || "", w.id_lead || "", w.criado_em || ""
      ];
    });
    writeRowsToSheet(sheetAgWait, rowsAgWait);
  }

  if (Array.isArray(data.agendaGoals)) {
    var sheetAgGoals = getOrCreateSheet(ss, "Agenda_Metas", [
      "ID Meta", "Título", "Tipo", "Responsável", "ID Evento", "Período", "Meta Alvo", "Meta Visitas", "Meta Leads", "Meta Conversão (%)", "Valor Manual", "Criado Em"
    ]);
    var rowsAgGoals = data.agendaGoals.map(function(g) {
      return [
        g.id_meta || "", g.titulo || "", g.tipo || "EVENTO", g.responsavel_id || "GERAL",
        g.id_evento || "", g.periodo || "", Number(g.meta_alvo || 0), Number(g.meta_visitas || 0),
        Number(g.meta_leads || 0), Number(g.meta_conversao || 0), Number(g.valor_manual || 0), g.criado_em || ""
      ];
    });
    writeRowsToSheet(sheetAgGoals, rowsAgGoals);
  }

  if (Array.isArray(data.objections)) {
    var sheetObj = getOrCreateSheet(ss, "Objecoes", [
      "ID", "Objeção / Título", "Categoria", "Resposta Recomendada", "Data Criação"
    ]);
    var rowsObj = data.objections.map(function(ob) {
      return [
        ob.id || "", ob.title || "", ob.category || "Geral", ob.response || "", ob.createdAt || ""
      ];
    });
    writeRowsToSheet(sheetObj, rowsObj);
  }

  if (Array.isArray(data.automations)) {
    var sheetAut = getOrCreateSheet(ss, "Automacoes", [
      "ID", "Nome", "Categoria", "Ativo", "Execuções", "Config JSON"
    ]);
    var rowsAut = data.automations.map(function(au) {
      var auStr = "";
      try { auStr = JSON.stringify(au); } catch (eAuS) {}
      return [
        au.id || "", au.name || "", au.category || "Geral",
        au.active ? "Sim" : "Não", Number(au.runs || 0), auStr
      ];
    });
    writeRowsToSheet(sheetAut, rowsAut);
  }

  if (Array.isArray(data.handoffRules)) {
    var sheetHr = getOrCreateSheet(ss, "Regras_Handoff", [
      "ID", "Nome", "Funil Origem", "Etapa Origem", "Funil Destino", "Etapa Destino", "Config JSON", "Ativo"
    ]);
    var rowsHr = data.handoffRules.map(function(hr) {
      var hrStr = "";
      try { hrStr = JSON.stringify(hr); } catch (eHrS) {}
      return [
        hr.id || "", hr.name || "", hr.sourcePipelineId || "", hr.sourceStage || "",
        hr.targetPipelineId || "", hr.targetStage || "Leads", hrStr, hr.active !== false ? "Sim" : "Não"
      ];
    });
    writeRowsToSheet(sheetHr, rowsHr);
  }

  if (Array.isArray(data.stageWorkflows)) {
    var sheetWf = getOrCreateSheet(ss, "Workflows_Etapas", [
      "Funil ID", "Etapa", "Config JSON"
    ]);
    var rowsWf = data.stageWorkflows.map(function(wf) {
      var wfStr = "";
      try { wfStr = JSON.stringify(wf); } catch (eWfS) {}
      return [wf.pipelineId || "", wf.stageName || wf.stage || "", wfStr];
    });
    writeRowsToSheet(sheetWf, rowsWf);
  }

  if (Array.isArray(data.automationLogs)) {
    var sheetAl = getOrCreateSheet(ss, "Logs_Automacao", [
      "ID", "Data / Hora", "ID Automação", "Target ID", "Target Nome", "Ação", "Resultado", "Duração (ms)", "Erro"
    ]);
    var rowsAl = data.automationLogs.slice(0, 500).map(function(lg) {
      return [
        lg.id || "", lg.timestamp || "", Number(lg.automationId || 0), lg.targetId || "",
        lg.targetName || "", lg.action || "", lg.result || "sucesso", Number(lg.durationMs || 0), lg.error || ""
      ];
    });
    writeRowsToSheet(sheetAl, rowsAl);
  }

  if (data.company || data.workingDays || data.holidays || data.visibility) {
    var sheetCfg = getOrCreateSheet(ss, "Config_Empresa", ["Chave", "Config JSON", "Atualizado Em"]);
    var cfgObj = {
      company: data.company || null,
      workingDays: data.workingDays || null,
      holidays: data.holidays || null,
      visibility: data.visibility || null
    };
    writeRowsToSheet(sheetCfg, [["geral", JSON.stringify(cfgObj), new Date().toISOString()]]);
  }
}

// =========================================================================
// CACHE SERVICE EM CHUNKS (SUPORTA BANCO COMPLETO ACIMA DE 100KB)
// =========================================================================
function stripHeavyBase64ForSheet(value) {
  if (typeof value === "string") {
    if (value.indexOf("data:image/") === 0 || value.indexOf("data:video/") === 0 || value.indexOf("data:audio/") === 0) {
      return "[MIDIA_NO_DRIVE_JSON]";
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(stripHeavyBase64ForSheet);
  }
  if (value && typeof value === "object") {
    var out = {};
    var keys = Object.keys(value);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      out[k] = stripHeavyBase64ForSheet(value[k]);
    }
    return out;
  }
  return value;
}

function buildLpRowValues(rawLp) {
  var lp = normalizeLandingPageModel(rawLp);
  var visits = Number(lp.visits || lp.viewsCount || 0);
  var leadsCount = Number(lp.leads || lp.leads_count || 0);
  var conv = visits > 0 ? Math.round((leadsCount / visits) * 100) : 0;
  var heroModel = (lp.hero && lp.hero.model) || lp.heroModel || lp.hero_model || "split_image";
  var lightJson = "";
  try {
    // Planilha recebe apenas metadados leves (sem imagens Base64!); JSON completo fica em lp_<id>.json no Drive.
    var stripped = stripHeavyBase64ForSheet(lp);
    stripped._lightweightSheetRow = true;
    lightJson = JSON.stringify(stripped);
  } catch (eSer) {
    lightJson = "";
  }
  var part1 = lightJson.length > 45000 ? lightJson.substring(0, 45000) : lightJson;
  var part2 = lightJson.length > 45000 ? lightJson.substring(45000, 90000) : "";
  var part3 = lightJson.length > 90000 ? lightJson.substring(90000, 135000) : "";

  return [
    lp.id || "",
    lp.title || lp.name || "",
    lp.slug || "",
    lp.status || "Ativa",
    visits,
    leadsCount,
    conv + "%",
    lp.type || "COMET CRO",
    lp.sector || lp.niche || "Geral",
    heroModel,
    lp.theme || "dark",
    lp.accentColor || "purple",
    lp.surveyId || "",
    lp.externalUrl || "",
    lp.created_at || lp.createdAt || "",
    lp.updated_at || lp.updatedAt || "",
    part1,
    part2,
    part3
  ];
}

function upsertSingleLandingPageInSheet(ss, rawLp) {
  var lpHeaders = [
    "ID", "Nome / Título", "Slug", "Status", "Visitas", "Leads Capturados",
    "Taxa Conv (%)", "Tipo", "Nicho / Oferta", "Modelo Hero", "Tema",
    "Cor Destaque", "Survey ID", "URL Externa", "Data Criação",
    "Última Atualização", "Config JSON", "Config JSON (Cont.)", "Config JSON (Cont. 2)"
  ];
  var sheetLP = getOrCreateSheet(ss, "Landing_Pages", lpHeaders);
  unhideSheetRowsAndFilters(sheetLP);
  var rowValues = buildLpRowValues(rawLp);
  var data = sheetLP.getDataRange().getValues();
  var targetId = String(rawLp.id || "").trim();
  var targetSlug = String(rawLp.slug || "").trim().toLowerCase();

  for (var i = 1; i < data.length; i++) {
    var rowId = String(data[i][0] || "").trim();
    var rowSlug = String(data[i][2] || "").trim().toLowerCase();
    if ((targetId && rowId === targetId) || (targetSlug && rowSlug && rowSlug === targetSlug)) {
      sheetLP.getRange(i + 1, 1, 1, rowValues.length).setValues([rowValues]);
      return;
    }
  }
  sheetLP.appendRow(rowValues);
}

function buildLpCacheKey(queryKey) {
  var norm = String(queryKey || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  if (norm.length > 80) norm = norm.substring(0, 80);
  return LP_CACHE_PREFIX + norm;
}

function buildSurveyCacheKey(queryKey) {
  var norm = String(queryKey || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  if (norm.length > 80) norm = norm.substring(0, 80);
  return SURVEY_CACHE_PREFIX + norm;
}

function getLpFromCache(queryKey) {
  try {
    if (!queryKey) return null;
    var cache = CacheService.getScriptCache();
    var directKey = buildLpCacheKey(queryKey);
    var slugKey = buildLpCacheKey(normalizeLookupSlug(queryKey));
    var raw = cache.get(directKey) || (slugKey !== directKey ? cache.get(slugKey) : null);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (parsed && parsed._chunked && parsed.baseKey && parsed.count > 0) {
      var chunkKeys = [];
      for (var i = 0; i < parsed.count; i++) {
        chunkKeys.push(parsed.baseKey + "_C_" + i);
      }
      var chunkMap = cache.getAll(chunkKeys);
      var parts = [];
      for (var j = 0; j < chunkKeys.length; j++) {
        if (!chunkMap[chunkKeys[j]]) return null;
        parts.push(chunkMap[chunkKeys[j]]);
      }
      return JSON.parse(parts.join(""));
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

function putLpToCache(queryKey, lpObj, surveyObj, companyObj) {
  try {
    if (!lpObj) return;
    var payloadStr = JSON.stringify({
      landingPage: lpObj,
      survey: surveyObj || null,
      company: companyObj || null
    });
    var cache = CacheService.getScriptCache();
    var aliasKeys = [];
    var rawAliases = [
      queryKey,
      lpObj.id,
      lpObj.originalId,
      lpObj.slug,
      lpObj.previewToken,
      normalizeLookupSlug(lpObj.slug || ""),
      normalizeLookupSlug(lpObj.title || lpObj.name || "")
    ];
    for (var ai = 0; ai < rawAliases.length; ai++) {
      if (!rawAliases[ai]) continue;
      var k = buildLpCacheKey(rawAliases[ai]);
      if (aliasKeys.indexOf(k) === -1) aliasKeys.push(k);
    }
    if (aliasKeys.length === 0) return;

    var batch = {};
    if (payloadStr.length <= 85000) {
      for (var bi = 0; bi < aliasKeys.length; bi++) {
        batch[aliasKeys[bi]] = payloadStr;
      }
      cache.putAll(batch, LP_CACHE_TTL_SECONDS);
    } else {
      var baseKey = buildLpCacheKey(lpObj.id || queryKey);
      var count = Math.ceil(payloadStr.length / CHUNK_CHAR_SIZE);
      if (count > 12) return; // Máximo ~780KB por LP em CacheService
      var metaStr = JSON.stringify({ _chunked: true, baseKey: baseKey, count: count });
      for (var ci = 0; ci < count; ci++) {
        var start = ci * CHUNK_CHAR_SIZE;
        batch[baseKey + "_C_" + ci] = payloadStr.substring(start, start + CHUNK_CHAR_SIZE);
      }
      for (var mi = 0; mi < aliasKeys.length; mi++) {
        batch[aliasKeys[mi]] = metaStr;
      }
      cache.putAll(batch, LP_CACHE_TTL_SECONDS);
    }
  } catch (e) {}
}

function getSurveyFromCache(queryKey) {
  try {
    if (!queryKey) return null;
    var cache = CacheService.getScriptCache();
    var directKey = buildSurveyCacheKey(queryKey);
    var slugKey = buildSurveyCacheKey(normalizeLookupSlug(queryKey));
    var raw = cache.get(directKey) || (slugKey !== directKey ? cache.get(slugKey) : null);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function putSurveyToCache(queryKey, surveyObj, companyObj) {
  try {
    if (!surveyObj) return;
    var payloadStr = JSON.stringify({
      survey: surveyObj,
      company: companyObj || null
    });
    if (payloadStr.length > 90000) return;
    var cache = CacheService.getScriptCache();
    var batch = {};
    if (queryKey) batch[buildSurveyCacheKey(queryKey)] = payloadStr;
    if (surveyObj.id) batch[buildSurveyCacheKey(surveyObj.id)] = payloadStr;
    if (surveyObj.slug) batch[buildSurveyCacheKey(surveyObj.slug)] = payloadStr;
    var sNorm = normalizeLookupSlug(surveyObj.name || "");
    if (sNorm) batch[buildSurveyCacheKey(sNorm)] = payloadStr;
    cache.putAll(batch, LP_CACHE_TTL_SECONDS);
  } catch (e) {}
}

function invalidateSurveyCache(surveyListOrKeys) {
  try {
    if (!surveyListOrKeys) return;
    var keys = [];
    var arr = Array.isArray(surveyListOrKeys) ? surveyListOrKeys : [surveyListOrKeys];
    arr.forEach(function(item) {
      if (!item) return;
      if (typeof item === "string") {
        keys.push(buildSurveyCacheKey(item));
        keys.push(buildSurveyCacheKey(normalizeLookupSlug(item)));
      } else {
        if (item.id) keys.push(buildSurveyCacheKey(item.id));
        if (item.slug) {
          keys.push(buildSurveyCacheKey(item.slug));
          keys.push(buildSurveyCacheKey(normalizeLookupSlug(item.slug)));
        }
        if (item.name || item.title) keys.push(buildSurveyCacheKey(normalizeLookupSlug(item.name || item.title)));
      }
    });
    if (keys.length > 0) {
      CacheService.getScriptCache().removeAll(keys);
    }
  } catch (e) {}
}

function invalidateLpCache(lpListOrKeys) {
  try {
    if (!lpListOrKeys) return;
    var keys = [];
    var arr = Array.isArray(lpListOrKeys) ? lpListOrKeys : [lpListOrKeys];
    arr.forEach(function(item) {
      if (!item) return;
      if (typeof item === "string") {
        keys.push(buildLpCacheKey(item));
        keys.push(buildLpCacheKey(normalizeLookupSlug(item)));
      } else {
        if (item.id) keys.push(buildLpCacheKey(item.id));
        if (item.originalId) keys.push(buildLpCacheKey(item.originalId));
        if (item.slug) {
          keys.push(buildLpCacheKey(item.slug));
          keys.push(buildLpCacheKey(normalizeLookupSlug(item.slug)));
        }
        if (item.title || item.name) keys.push(buildLpCacheKey(normalizeLookupSlug(item.title || item.name)));
        if (item.previewToken) keys.push(buildLpCacheKey(item.previewToken));
      }
    });
    if (keys.length > 0) {
      CacheService.getScriptCache().removeAll(keys);
    }
  } catch (e) {}
}

function getFromChunkedCache() {
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get(CACHE_META_KEY);
    if (!metaRaw) return null;
    var meta = JSON.parse(metaRaw);
    if (!meta || !meta.count || meta.count <= 0) return null;

    var keys = [];
    for (var i = 0; i < meta.count; i++) {
      keys.push(CACHE_CHUNK_PREFIX + i);
    }
    var map = cache.getAll(keys);
    var parts = [];
    for (var j = 0; j < keys.length; j++) {
      var chunk = map[keys[j]];
      if (chunk === undefined || chunk === null) {
        return null; // Algum chunk expirou
      }
      parts.push(chunk);
    }
    return parts.join("");
  } catch (e) {
    return null;
  }
}

function putToChunkedCache(valueStr, ttl) {
  try {
    if (!valueStr || typeof valueStr !== "string") return;
    var cache = CacheService.getScriptCache();
    var ttlSec = ttl || CACHE_TTL_SECONDS;
    var totalLen = valueStr.length;
    var count = Math.ceil(totalLen / CHUNK_CHAR_SIZE);
    if (count > MAX_CHUNKS) {
      return; // Excede limite máximo de 3MB em cache
    }
    var batch = {};
    for (var i = 0; i < count; i++) {
      var start = i * CHUNK_CHAR_SIZE;
      batch[CACHE_CHUNK_PREFIX + i] = valueStr.substring(start, start + CHUNK_CHAR_SIZE);
    }
    batch[CACHE_META_KEY] = JSON.stringify({ count: count, length: totalLen, ts: new Date().getTime() });
    cache.putAll(batch, ttlSec);
  } catch (e) {}
}

function invalidateDatabaseCache() {
  try {
    var cache = CacheService.getScriptCache();
    var keys = [CACHE_META_KEY, "SALEAD_DATABASE_ROOT_CACHE"];
    for (var i = 0; i < MAX_CHUNKS; i++) {
      keys.push(CACHE_CHUNK_PREFIX + i);
    }
    cache.removeAll(keys);
  } catch (e) {}
}

// =========================================================================
// SEGURANÇA, DRIVE FOLDERS, SHEETS BATCH HELPERS E BACKUP DIÁRIO
// =========================================================================
function inspectDriveDataState(folder, ss) {
  var summary = {
    leads: 0,
    landingPages: 0,
    surveys: 0,
    products: 0,
    tasks: 0,
    agendaEvents: 0,
    agendaBookings: 0,
    playbooks: 0,
    totalRecords: 0
  };
  try {
    var raw = readDatabaseRootRaw(folder);
    if (raw && typeof raw === "object") {
      summary.leads = (Array.isArray(raw.leads) ? raw.leads.length : 0) + (Array.isArray(raw.leads_landing_pages) ? raw.leads_landing_pages.length : 0);
      summary.landingPages = Array.isArray(raw.landingPages) ? raw.landingPages.length : 0;
      summary.surveys = Array.isArray(raw.surveys) ? raw.surveys.length : 0;
      summary.products = Array.isArray(raw.products) ? raw.products.length : 0;
      summary.tasks = Array.isArray(raw.tasks) ? raw.tasks.length : 0;
      summary.agendaEvents = Array.isArray(raw.agendaEvents) ? raw.agendaEvents.length : 0;
      summary.agendaBookings = Array.isArray(raw.agendaBookings) ? raw.agendaBookings.length : 0;
      summary.playbooks = Array.isArray(raw.playbooks) ? raw.playbooks.length : 0;
    }
    if (ss) {
      var checkSheetRows = function(name) {
        var sh = ss.getSheetByName(name);
        return sh ? Math.max(0, sh.getLastRow() - 1) : 0;
      };
      summary.leads = Math.max(summary.leads, checkSheetRows("Leads") + checkSheetRows("Leads_LandingPages"));
      summary.landingPages = Math.max(summary.landingPages, checkSheetRows("Landing_Pages"));
      summary.surveys = Math.max(summary.surveys, checkSheetRows("Diagnosticos_Surveys"));
      summary.products = Math.max(summary.products, checkSheetRows("Produtos"));
      summary.agendaEvents = Math.max(summary.agendaEvents, checkSheetRows("Agenda_Eventos"));
      summary.agendaBookings = Math.max(summary.agendaBookings, checkSheetRows("Agenda_Agendamentos"));
      summary.playbooks = Math.max(summary.playbooks, checkSheetRows("Playbooks"));
    }
    summary.totalRecords = summary.leads + summary.landingPages + summary.surveys + summary.products + summary.tasks + summary.agendaEvents + summary.agendaBookings + summary.playbooks;
  } catch (eInsp) {}
  return {
    hasExistingData: summary.totalRecords > 0,
    dataSummary: summary
  };
}

function validateSecurityToken(e, payload) {
  var scriptSecret = PropertiesService.getScriptProperties().getProperty("API_SECRET") || "";
  if (!scriptSecret) {
    return { valid: true };
  }
  var providedToken = "";
  if (payload && (payload.apiToken || payload.token)) {
    providedToken = String(payload.apiToken || payload.token).trim();
  } else if (e && e.parameter && (e.parameter.apiToken || e.parameter.token || e.parameter.access_token)) {
    providedToken = String(e.parameter.apiToken || e.parameter.token || e.parameter.access_token).trim();
  }
  if (providedToken && providedToken === scriptSecret) {
    return { valid: true };
  }
  return { valid: false, error: "Acesso não autorizado: Token de segurança (API Secret) ausente ou inválido." };
}

function unhideSheetRowsAndFilters(sheet) {
  if (!sheet) return;
  try {
    if (typeof sheet.isSheetHidden === "function" && sheet.isSheetHidden()) {
      sheet.showSheet();
    }
  } catch (eSh) {}
  try {
    var existingFilter = sheet.getFilter();
    if (existingFilter) existingFilter.remove();
  } catch (eFilt) {}
  try {
    var maxRows = sheet.getMaxRows();
    if (maxRows > 0) sheet.showRows(1, maxRows);
  } catch (eRows) {}
  try {
    var maxCols = sheet.getMaxColumns();
    if (maxCols > 0) sheet.showColumns(1, maxCols);
  } catch (eCols) {}
}

function unhideAllSheets(ss) {
  if (!ss) return;
  try {
    var sheets = ss.getSheets();
    for (var i = 0; i < sheets.length; i++) {
      unhideSheetRowsAndFilters(sheets[i]);
    }
  } catch (eAll) {}
}

function trashLpFileInDrive(folder, lpId) {
  try {
    if (!folder || !lpId) return;
    var lpFolder = getLpJsonFolder(folder, false);
    if (!lpFolder) return;
    var files = lpFolder.getFilesByName(getSafeLpFileName(lpId));
    while (files.hasNext()) {
      try { files.next().setTrashed(true); } catch (eTr) {}
    }
  } catch (e) {}
}

function pruneLpFolderToIds(folder, keptLps) {
  try {
    if (!folder) return;
    var keepFileNames = {};
    (keptLps || []).forEach(function(lp) {
      if (lp && lp.id) keepFileNames[getSafeLpFileName(lp.id)] = true;
    });
    var lpFolder = getLpJsonFolder(folder, false);
    if (lpFolder) {
      var it = lpFolder.getFiles();
      while (it.hasNext()) {
        var f = it.next();
        if (!keepFileNames[f.getName()]) {
          try { f.setTrashed(true); } catch (eT) {}
        }
      }
    }
    rebuildLpIndexFromList(folder, keptLps || []);
  } catch (e) {}
}

function writeRowsToSheet(sheet, rows) {
  unhideSheetRowsAndFilters(sheet);
  var lastRow = sheet.getLastRow();
  var maxRows = sheet.getMaxRows();
  var lastCol = Math.max(sheet.getLastColumn(), (rows && rows[0] ? rows[0].length : 1));
  if (maxRows > 1 && lastCol > 0) {
    var clearCount = Math.max(lastRow - 1, 0);
    if (clearCount > 0) {
      sheet.getRange(2, 1, Math.min(clearCount, maxRows - 1), lastCol).clearContent();
    }
  }
  if (rows && rows.length > 0 && rows[0] && rows[0].length > 0) {
    sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
}

function updateLandingPageLeadCount(ss, lpId, lpTitle) {
  try {
    var lpSheet = ss.getSheetByName("Landing_Pages");
    if (lpSheet) {
      var data = lpSheet.getDataRange().getValues();
      var headersL = (data[0] || []).map(function(h) {
        return String(h || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim();
      });
      var idxVisits = headersL.indexOf("visitas") !== -1 ? headersL.indexOf("visitas") : 4;
      var idxLeads = headersL.indexOf("leads capturados") !== -1 ? headersL.indexOf("leads capturados") : 5;
      var idxConv = headersL.indexOf("taxa conv (%)") !== -1 ? headersL.indexOf("taxa conv (%)") : 6;
      var idxUpdated = headersL.indexOf("ultima atualizacao") !== -1 ? headersL.indexOf("ultima atualizacao") : (data[0] && data[0].length >= 16 ? 15 : 10);

      for (var i = 1; i < data.length; i++) {
        var rowId = String(data[i][0] || "");
        var rowTitle = String(data[i][1] || "");
        var rowSlug = String(data[i][2] || "");
        if ((lpId && (rowId === String(lpId) || rowSlug === String(lpId))) || (lpTitle && rowTitle === String(lpTitle))) {
          var currentLeads = Number(data[i][idxLeads] || 0) + 1;
          var currentVisits = Number(data[i][idxVisits] || 0);
          if (currentVisits < currentLeads) currentVisits = currentLeads;
          var newConv = currentVisits > 0 ? Math.round((currentLeads / currentVisits) * 100) : 0;
          data[i][idxVisits] = currentVisits;
          data[i][idxLeads] = currentLeads;
          data[i][idxConv] = newConv + "%";
          if (idxUpdated < data[i].length) {
            data[i][idxUpdated] = new Date().toISOString();
          }
          lpSheet.getRange(i + 1, 1, 1, data[i].length).setValues([data[i]]);
          break;
        }
      }
    }
  } catch(e) {}
}

function getOrCreateSpreadsheet(folder, customSpreadsheetId) {
  if (customSpreadsheetId) {
    try {
      if (String(customSpreadsheetId).indexOf("docs.google.com") !== -1) {
        return SpreadsheetApp.openByUrl(String(customSpreadsheetId));
      }
      return SpreadsheetApp.openById(String(customSpreadsheetId));
    } catch (eCustom) {}
  }

  var props = PropertiesService.getScriptProperties();
  var cachedSsId = props.getProperty("SALEAD_PROP_SS_ID");
  if (cachedSsId) {
    try {
      return SpreadsheetApp.openById(cachedSsId);
    } catch (eCachedSs) {}
  }

  try {
    var activeSs = SpreadsheetApp.getActiveSpreadsheet();
    if (activeSs) {
      try { props.setProperty("SALEAD_PROP_SS_ID", activeSs.getId()); } catch (eP0) {}
      return activeSs;
    }
  } catch (eActive) {}

  try {
    var files = folder.getFilesByName(SPREADSHEET_BASE_NAME);
    if (files.hasNext()) {
      var foundSsId = files.next().getId();
      try { props.setProperty("SALEAD_PROP_SS_ID", foundSsId); } catch (eP1) {}
      return SpreadsheetApp.openById(foundSsId);
    }
    var sheetFiles = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
    if (sheetFiles.hasNext()) {
      var anySsId = sheetFiles.next().getId();
      try { props.setProperty("SALEAD_PROP_SS_ID", anySsId); } catch (eP2) {}
      return SpreadsheetApp.openById(anySsId);
    }
  } catch (eSearch) {}

  if (DEFAULT_SPREADSHEET_ID) {
    try {
      var defSs = SpreadsheetApp.openById(String(DEFAULT_SPREADSHEET_ID));
      try { props.setProperty("SALEAD_PROP_SS_ID", defSs.getId()); } catch (eP3) {}
      return defSs;
    } catch (eDef) {}
  }

  var newSs = SpreadsheetApp.create(SPREADSHEET_BASE_NAME);
  var ssFile = DriveApp.getFileById(newSs.getId());
  try {
    ssFile.moveTo(folder);
  } catch (eMove) {
    try {
      folder.addFile(ssFile);
      DriveApp.getRootFolder().removeFile(ssFile);
    } catch (eFallback) {}
  }
  try { props.setProperty("SALEAD_PROP_SS_ID", newSs.getId()); } catch (eP4) {}
  return newSs;
}

function getOrCreateSheet(ss, sheetName, headers) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    var defaultSheet = ss.getSheetByName("Página1") || ss.getSheetByName("Sheet1");
    if (defaultSheet && ss.getSheets().length > 1) {
      try { ss.deleteSheet(defaultSheet); } catch(e) {}
    }
  }
  if (headers) {
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      var range = sheet.getRange(1, 1, 1, headers.length);
      range.setFontWeight("bold");
      range.setBackground("#0F172A");
      range.setFontColor("#FFFFFF");
      sheet.setFrozenRows(1);
    } else if (sheet.getLastColumn() < headers.length) {
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setValues([headers]);
      headerRange.setFontWeight("bold");
      headerRange.setBackground("#0F172A");
      headerRange.setFontColor("#FFFFFF");
      sheet.setFrozenRows(1);
    }
  }
  return sheet;
}

function buildSafeSurveySheetName(surveyName) {
  var clean = (surveyName || "Pesquisa")
    .replace(/[:\\/?*[\\]]/g, "-")
    .trim();
  if (clean.length > 24) clean = clean.substring(0, 24);
  return "Pesq - " + clean;
}

function mergeDatabaseObjects(existing, incoming) {
  if (!existing) return incoming;
  if (!incoming) return existing;
  var result = Object.assign({}, incoming);
  for (var key in existing) {
    if (incoming[key] === undefined) {
      result[key] = existing[key];
    }
  }
  if (Array.isArray(result.landingPages)) {
    result.landingPages = result.landingPages.map(normalizeLandingPageModel);
  }
  if (result.activePreviewPage) {
    result.activePreviewPage = normalizeLandingPageModel(result.activePreviewPage);
  }
  result.ultimoBackup = new Date().toISOString();
  return result;
}

function setupDailyBackupTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "runDailyBackup") return;
  }
  ScriptApp.newTrigger("runDailyBackup").timeBased().everyDays(1).atHour(0).create();
}

function getCachedFolderByProp(propKey, folderName, parentFolder) {
  var props = PropertiesService.getScriptProperties();
  var cachedId = props.getProperty(propKey);
  if (cachedId) {
    try {
      var f = DriveApp.getFolderById(cachedId);
      if (f && !f.isTrashed()) return f;
    } catch (e) {}
  }
  var resolved = getOrCreateFolder(folderName, parentFolder);
  try { props.setProperty(propKey, resolved.getId()); } catch (eProp) {}
  return resolved;
}

function getSaleadFolders() {
  var rootFolder = getCachedFolderByProp("SALEAD_PROP_ROOT_ID", ROOT_FOLDER_NAME, null);
  var dataFolder = getCachedFolderByProp("SALEAD_PROP_DATA_ID", DATA_FOLDER_NAME, rootFolder);
  var backupFolder = getCachedFolderByProp("SALEAD_PROP_BACKUP_ID", BACKUP_FOLDER_NAME, rootFolder);
  var mediaFolder = getCachedFolderByProp("SALEAD_PROP_MEDIA_ID", MEDIA_FOLDER_NAME, rootFolder);
  var archiveFolder = getCachedFolderByProp("SALEAD_PROP_ARCHIVE_ID", ARCHIVE_FOLDER_NAME, rootFolder);
  var inboxFolder = getCachedFolderByProp("SALEAD_PROP_INBOX_ID", INBOX_FOLDER_NAME, rootFolder);
  var processedFolder = getCachedFolderByProp("SALEAD_PROP_INBOX_DONE_ID", INBOX_DONE_FOLDER_NAME, inboxFolder);
  var errorsFolder = getCachedFolderByProp("SALEAD_PROP_INBOX_ERR_ID", INBOX_ERROR_FOLDER_NAME, inboxFolder);
  return {
    root: rootFolder,
    data: dataFolder,
    backup: backupFolder,
    media: mediaFolder,
    archive: archiveFolder,
    inbox: inboxFolder,
    processed: processedFolder,
    errors: errorsFolder
  };
}

function getOrCreateNestedFolder(baseFolder, categoryPath) {
  var cleanPath = String(categoryPath || "Geral").replace(/\\\\/g, "/");
  var parts = cleanPath.split("/");
  var current = baseFolder;
  for (var i = 0; i < parts.length; i++) {
    var seg = String(parts[i] || "").trim().replace(/[^a-zA-Z0-9À-ÿ _-]/g, "_").slice(0, 60);
    if (!seg) continue;
    current = getOrCreateFolder(seg, current);
  }
  return current;
}

function handleFastMediaUpload(payload) {
  try {
    var mediaBase64 = payload.base64Data || payload.base64 || "";
    if (!mediaBase64) {
      return jsonResponse({ status: "error", message: "Sem dados de mídia." }, 400);
    }
    var category = String(payload.folderCategory || payload.category || "Geral");
    var rawName = String(payload.fileName || ("media_" + new Date().getTime() + ".jpg"));
    var safeName = rawName.replace(/[^a-zA-Z0-9À-ÿ._-]/g, "_").slice(0, 100);
    var mimeTypeStr = String(payload.mimeType || "image/jpeg");

    if (mediaBase64.indexOf(",") !== -1) {
      var prefixMeta = mediaBase64.substring(0, mediaBase64.indexOf(","));
      if (prefixMeta.indexOf("data:") === 0 && prefixMeta.indexOf(";") > 5) {
        mimeTypeStr = prefixMeta.substring(5, prefixMeta.indexOf(";"));
      }
      mediaBase64 = mediaBase64.substring(mediaBase64.indexOf(",") + 1);
    }

    var folders = getSaleadFolders();
    var targetFolder = getOrCreateNestedFolder(folders.media, category);
    var decodedBlob = Utilities.newBlob(Utilities.base64Decode(mediaBase64), mimeTypeStr, safeName);
    var newFile = targetFolder.createFile(decodedBlob);
    try { newFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (eShare) {}

    var fileId = newFile.getId();
    return jsonResponse({
      status: "success",
      fileId: fileId,
      folderPath: "SALEAD/Midia/" + category,
      url: "https://lh3.googleusercontent.com/d/" + fileId,
      driveUrl: newFile.getUrl(),
      message: "Imagem salva em SALEAD/Midia/" + category + "!"
    });
  } catch (err) {
    return jsonResponse({ status: "error", statusCode: 500, message: "Erro ao salvar imagem no Drive: " + err.toString() }, 500);
  }
}

function getOrCreateYearArchiveSpreadsheet(archiveFolder, yearStr) {
  var archName = "SALEAD_HISTORICO_" + yearStr;
  var files = archiveFolder.getFilesByName(archName);
  if (files.hasNext()) {
    return SpreadsheetApp.openById(files.next().getId());
  }
  var ssNew = SpreadsheetApp.create(archName);
  try {
    var fNew = DriveApp.getFileById(ssNew.getId());
    moveFileToFolderSafe(fNew, archiveFolder, DriveApp.getRootFolder());
  } catch (eMoveArch) {}
  return ssNew;
}

function getArchiveStatusInfo(folders, spreadsheet) {
  var targets = [
    { name: "Leads_LandingPages", label: "Leads de LPs" },
    { name: "Respostas_Gerais", label: "Respostas de Pesquisas" },
    { name: "leadtest", label: "Leads de Teste" },
    { name: "Agenda_Agendamentos", label: "Agendamentos" },
    { name: "Landing_Pages", label: "Índice de LPs" }
  ];
  var sheetsInfo = [];
  for (var i = 0; i < targets.length; i++) {
    var sh = spreadsheet.getSheetByName(targets[i].name);
    var rows = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
    sheetsInfo.push({
      name: targets[i].name,
      label: targets[i].label,
      rows: rows,
      threshold: ARCHIVE_ROW_THRESHOLD,
      nearLimit: rows >= Math.floor(ARCHIVE_ROW_THRESHOLD * 0.7)
    });
  }
  return {
    status: "success",
    threshold: ARCHIVE_ROW_THRESHOLD,
    mediaFolderUrl: folders.media ? folders.media.getUrl() : "",
    archiveFolderUrl: folders.archive ? folders.archive.getUrl() : "",
    sheets: sheetsInfo
  };
}

function rotateSingleSheetIfOversized(spreadsheet, sheetName, headers, minRowsToRotate, folders) {
  var sh = spreadsheet.getSheetByName(sheetName);
  if (!sh) return { sheet: sheetName, rotatedRows: 0, skipped: true };
  var lastRow = sh.getLastRow();
  var dataRowsCount = Math.max(0, lastRow - 1);
  if (dataRowsCount <= 0) return { sheet: sheetName, rotatedRows: 0, skipped: true };
  if (minRowsToRotate > 0 && dataRowsCount < minRowsToRotate) {
    return { sheet: sheetName, rotatedRows: 0, currentRows: dataRowsCount, skipped: true };
  }

  var now = new Date();
  var yearStr = String(now.getFullYear());
  var monthStr = String(now.getMonth() + 1);
  if (monthStr.length === 1) monthStr = "0" + monthStr;
  var archSs = getOrCreateYearArchiveSpreadsheet(folders.archive, yearStr);
  var archTabName = (sheetName + "_" + yearStr + "_" + monthStr).slice(0, 95);
  var numCols = Math.max(headers.length, sh.getLastColumn());
  var dataValues = sh.getRange(2, 1, dataRowsCount, numCols).getValues();
  var archSheet = getOrCreateSheet(archSs, archTabName, headers);
  var startRow = Math.max(2, archSheet.getLastRow() + 1);
  archSheet.getRange(startRow, 1, dataValues.length, dataValues[0].length).setValues(dataValues);

  // Limpa somente as linhas arquivadas mantendo o cabeçalho intacto
  sh.deleteRows(2, dataRowsCount);
  return {
    sheet: sheetName,
    rotatedRows: dataRowsCount,
    archiveSpreadsheetUrl: archSs.getUrl(),
    archiveTab: archTabName,
    skipped: false
  };
}

function rotateAllHeavySheets(spreadsheet, folders, minRowsToRotate) {
  var heavyDefs = [
    {
      name: "leadtest",
      headers: ["Data / Hora", "ID Lead", "Landing Page (Título)", "ID Landing Page", "Nome", "WhatsApp", "E-mail", "Empresa", "Origem", "UTM Source", "UTM Medium", "UTM Campaign", "Respostas / Quiz", "Status"]
    },
    {
      name: "Leads_LandingPages",
      headers: ["Data / Hora", "ID Lead", "Landing Page (Título)", "ID Landing Page", "Nome", "WhatsApp", "E-mail", "Empresa", "Origem", "UTM Source", "UTM Medium", "UTM Campaign", "Respostas / Quiz", "Status"]
    },
    {
      name: "Respostas_Gerais",
      headers: ["Data / Hora", "ID Resposta", "Pesquisa (Nome)", "ID Pesquisa", "Nome Participante", "WhatsApp", "E-mail", "Empresa", "Score", "Temperatura", "Respostas Completas"]
    }
  ];
  var results = [];
  var totalRotated = 0;
  for (var i = 0; i < heavyDefs.length; i++) {
    var r = rotateSingleSheetIfOversized(spreadsheet, heavyDefs[i].name, heavyDefs[i].headers, minRowsToRotate, folders);
    results.push(r);
    totalRotated += (r.rotatedRows || 0);
  }
  return {
    status: "success",
    totalRotated: totalRotated,
    results: results,
    archiveFolderUrl: folders.archive ? folders.archive.getUrl() : "",
    message: totalRotated > 0
      ? totalRotated + " linha(s) arquivada(s) em SALEAD/Arquivo_Historico/ com sucesso!"
      : "Nenhuma aba atingiu o limite para rotação."
  };
}

// =========================================================================
// MOTOR v4.0: INBOX SEM LOCK + CONSOLIDADOR EM LOTE (ESCALA 100-500+ SIMULTÂNEOS)
// =========================================================================
function countFilesInFolderFast(folder, limit) {
  var cap = limit || 500;
  var count = 0;
  try {
    var iter = folder.getFiles();
    while (iter.hasNext() && count < cap) {
      iter.next();
      count++;
    }
  } catch (e) {}
  return count;
}

function getInboxQueueStatus(folders) {
  var pending = countFilesInFolderFast(folders.inbox, 500);
  var processed = countFilesInFolderFast(folders.processed, 500);
  var errors = countFilesInFolderFast(folders.errors, 500);
  var hasTrigger = false;
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "consolidateInboxBatchTrigger") {
        hasTrigger = true;
        break;
      }
    }
  } catch (eT) {}
  return {
    status: "success",
    pending: pending,
    processed: processed,
    errors: errors,
    triggerActive: hasTrigger,
    checkedAt: new Date().toISOString()
  };
}

function handleFastInboxIngest(action, payload) {
  try {
    var reqId = String(payload.requestId || (payload.data && payload.data.requestId) || ("req_" + Utilities.getUuid().slice(0, 12)));
    var cache = CacheService.getScriptCache();
    var idempKey = INBOX_IDEMP_PREFIX + reqId.slice(0, 80);

    try {
      var prevCached = cache.get(idempKey);
      if (prevCached) {
        return ContentService.createTextOutput(prevCached).setMimeType(ContentService.MimeType.JSON);
      }
    } catch (ePrev) {}

    var folders = getSaleadFolders();
    var nowIso = new Date().toISOString();
    var safeAction = action.replace(/[^A-Z0-9_]/g, "");
    var safeReq = reqId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    var fileName = safeAction + "_" + new Date().getTime() + "_" + safeReq + ".json";

    var isLpSaveAction = (action === "SAVE_LANDING_PAGE" || action === "UPSERT_LANDING_PAGE" || action === "SAVE_LP");
    var rawFastLp = isLpSaveAction
      ? (payload.landingPage || payload.page || payload.lp || (payload.data && (payload.data.landingPage || payload.data.page || payload.data)) || null)
      : null;
    var fastNormalizedLp = null;

    if (isLpSaveAction && rawFastLp && typeof rawFastLp === "object") {
      fastNormalizedLp = normalizeLandingPageModel(rawFastLp);
      if (!fastNormalizedLp.id) fastNormalizedLp.id = "lp_" + new Date().getTime();
      fastNormalizedLp.updatedAt = nowIso;
      fastNormalizedLp.updated_at = nowIso;
      if (!fastNormalizedLp.createdAt && !fastNormalizedLp.created_at) {
        fastNormalizedLp.createdAt = nowIso;
        fastNormalizedLp.created_at = nowIso;
      }
      // Grava JSON individual lossless + CacheService imediatamente (sem LockService!)
      // para o link público abrir no celular em segundos enquanto a linha do Sheets sobe via Inbox.
      try {
        writeLpFileToDrive(folders.data, fastNormalizedLp);
        putLpToCache(fastNormalizedLp.id, fastNormalizedLp, null, null);
        if (fastNormalizedLp.slug) putLpToCache(fastNormalizedLp.slug, fastNormalizedLp, null, null);
        if (fastNormalizedLp.previewToken) putLpToCache(fastNormalizedLp.previewToken, fastNormalizedLp, null, null);
      } catch (eLpFast) {}
    }

    var envelope = {
      requestId: reqId,
      action: action,
      receivedAt: nowIso,
      isTest: Boolean(payload.isTest === true || (payload.lead && payload.lead.isTest === true)),
      lead: payload.lead || (payload.data && payload.data.lead) || null,
      surveyResponse: payload.surveyResponse || payload.response || (payload.data && payload.data.surveyResponse) || null,
      booking: payload.booking || (payload.data && payload.data.booking) || null,
      landingPage: fastNormalizedLp,
      data: isLpSaveAction ? null : (payload.data || null)
    };

    folders.inbox.createFile(fileName, JSON.stringify(envelope), MimeType.PLAIN_TEXT);

    var responseObj = {
      success: true,
      status: "success",
      statusCode: 200,
      queued: true,
      mode: "inbox_lock_free",
      requestId: reqId,
      inboxFile: fileName,
      receivedAt: nowIso,
      message: isLpSaveAction
        ? "Landing Page salva imediatamente no Drive/Cache e enfileirada no Inbox para atualização automática do Google Sheets!"
        : "Registro recebido com segurança na Caixa de Entrada (Inbox) sem fila!"
    };
    if (fastNormalizedLp) {
      responseObj.landingPage = fastNormalizedLp;
      responseObj.lp = fastNormalizedLp;
      responseObj.page = fastNormalizedLp;
    }
    var respStr = JSON.stringify(responseObj);
    try { cache.put(idempKey, respStr, 21600); } catch (ePut) {}
    return ContentService.createTextOutput(respStr).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return jsonResponse({ status: "error", statusCode: 500, message: "Erro ao gravar no Inbox: " + err.toString() }, 500);
  }
}

function appendRowsBatchFast(spreadsheet, sheetName, headers, rows) {
  if (!rows || rows.length === 0) return;
  var sheet = getOrCreateSheet(spreadsheet, sheetName, headers);
  var startRow = Math.max(2, sheet.getLastRow() + 1);
  sheet.getRange(startRow, 1, rows.length, headers.length).setValues(rows);
}

function moveFileToFolderSafe(file, targetFolder, sourceFolder) {
  try {
    file.moveTo(targetFolder);
  } catch (eMove) {
    try {
      targetFolder.addFile(file);
      sourceFolder.removeFile(file);
    } catch (eFallback) {}
  }
}

function consolidateInboxBatchInternal(folders, spreadsheet, maxItems) {
  var cap = maxItems || INBOX_MAX_BATCH;
  var iter = folders.inbox.getFiles();
  var files = [];
  while (iter.hasNext() && files.length < cap) {
    files.push(iter.next());
  }

  if (files.length === 0) {
    return {
      status: "success",
      processed: 0,
      skippedDuplicates: 0,
      errors: 0,
      remainingInbox: 0,
      message: "Inbox vazio — nada pendente para consolidar."
    };
  }

  var dbObj = readDatabaseRootRaw(folders.data) || {};
  if (!Array.isArray(dbObj.leads)) dbObj.leads = [];
  if (!Array.isArray(dbObj.landingPages)) dbObj.landingPages = [];
  if (!Array.isArray(dbObj.surveyResponses)) dbObj.surveyResponses = [];
  if (!Array.isArray(dbObj.agendaBookings)) dbObj.agendaBookings = [];
  if (!Array.isArray(dbObj.processedRequestIds)) dbObj.processedRequestIds = [];

  var seenReq = {};
  for (var sIdx = 0; sIdx < dbObj.processedRequestIds.length; sIdx++) {
    seenReq[dbObj.processedRequestIds[sIdx]] = true;
  }

  var lpRows = [];
  var lpTestRows = [];
  var mainLeadRows = [];
  var surveyRows = [];
  var bookingRows = [];
  var lpUpsertMap = {};
  var processedFiles = [];
  var skippedDuplicates = 0;
  var errorCount = 0;
  var nowIso = new Date().toISOString();
  var nowFmt = formatDate(new Date());

  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    try {
      var raw = f.getBlob().getDataAsString();
      var env = JSON.parse(raw);
      var reqId = String(env.requestId || "");
      if (reqId && seenReq[reqId]) {
        skippedDuplicates++;
        processedFiles.push(f);
        continue;
      }

      var act = String(env.action || "");
      if (act === "SUBMIT_LP_LEAD" && env.lead) {
        var ld = env.lead;
        var leadId = ld.id || ("lead_" + Utilities.getUuid());
        var lpTitle = ld.landingPageTitle || ld.pageTitle || "Landing Page";
        var lpId = ld.landingPageId || ld.pageId || "";
        var utm = ld.utm || ld.utms || {};
        var ansStr = typeof ld.answers === "object" ? JSON.stringify(ld.answers) : String(ld.answers || "");
        if (env.isTest || ld.isTest) {
          lpTestRows.push([nowFmt, leadId, lpTitle, lpId, ld.name || "", ld.whatsapp || "", ld.email || "", ld.company || "", ld.source || "Landing Page (Teste)", utm.utm_source || utm.source || "", utm.utm_medium || utm.medium || "", utm.utm_campaign || utm.campaign || "", ansStr, "Lead de Teste"]);
        } else {
          var ldPipe = String(ld.pipelineId || ld.pipeline_id || "").trim() || (
            String(ld.temperature || "").toLowerCase().indexOf("quente") !== -1 ? "sdr" :
            String(ld.temperature || "").toLowerCase().indexOf("morno") !== -1 ? "bdr" : "prospection"
          );
          var ldRawStage = String(ld.stage || "").trim();
          var ldStageLow = ldRawStage.toLowerCase();
          var ldStage = (!ldRawStage || ldStageLow === "leads" || ldStageLow === "lead" || ldStageLow === "oportunidade" || ldStageLow === "novo")
            ? (ldPipe === "sdr" ? "Lead/Oportunidade Recebida" : ldPipe === "bdr" ? "Prospect Alvo" : ldPipe === "sales" ? "Reunião Agendada" : "Novo Lead")
            : ldRawStage;
          lpRows.push([nowFmt, leadId, lpTitle, lpId, ld.name || "", ld.whatsapp || "", ld.email || "", ld.company || "", ld.source || "Landing Page", utm.utm_source || utm.source || "", utm.utm_medium || utm.medium || "", utm.utm_campaign || utm.campaign || "", ansStr, "Novo Lead"]);
          mainLeadRows.push([leadId, ld.name || "", ld.company || "", ld.email || "", ld.whatsapp || "", Number(ld.value || 0), ldStage, ld.owner || "Inbound LP", ld.temperature || "Quente", ld.source || ("LP: " + lpTitle), Number(ld.score || 85), "LP, " + lpTitle, nowIso, "Capturado via Inbox LP: " + lpTitle, ldPipe, ""]);
          var exLeadIdx = dbObj.leads.findIndex(function(item) { return item && item.id === leadId; });
          var leadRec = {
            id: leadId,
            name: ld.name || "Lead Capturado",
            company: ld.company || "",
            email: ld.email || "",
            whatsapp: ld.whatsapp || "",
            value: Number(ld.value || 0),
            stage: ldStage,
            owner: ld.owner || "Inbound LP",
            pipelineId: ldPipe,
            source: ld.source || ("LP: " + lpTitle),
            classification: "Lead",
            temperature: ld.temperature || "Quente",
            landingPage: lpTitle,
            landingPageId: lpId,
            tags: Array.isArray(ld.tags) ? ld.tags : ["inbound", "landing-page"],
            score: Number(ld.score || 85),
            quizAnswers: ld.answers || {},
            utms: utm,
            createdAt: ld.submittedAt || nowIso
          };
          if (exLeadIdx >= 0) dbObj.leads[exLeadIdx] = Object.assign({}, dbObj.leads[exLeadIdx], leadRec);
          else dbObj.leads.unshift(leadRec);
        }
      } else if (act === "SUBMIT_SURVEY_RESPONSE" && env.surveyResponse) {
        var sr = env.surveyResponse;
        var respId = sr.id || ("resp_" + Utilities.getUuid());
        var srvName = sr.surveyName || "Pesquisa";
        var srvId = sr.surveyId || "pesquisa_geral";
        surveyRows.push([nowFmt, respId, srvName, srvId, sr.leadName || "", sr.leadWhatsapp || "", sr.leadEmail || "", sr.leadCompany || "", sr.score || 0, sr.temperature || "Morno", JSON.stringify(sr.answers || {})]);
        dbObj.surveyResponses.unshift(Object.assign({ id: respId, createdAt: nowIso }, sr));
      } else if ((act === "BOOKING_CREATE" || act === "FAST_INGEST_BOOKING") && env.booking) {
        var bk = env.booking;
        var bkId = bk.id_agendamento || ("AGD_" + Utilities.getUuid().slice(0, 8));
        bookingRows.push([nowFmt, bkId, bk.protocolo || "", bk.evento_nome || "", bk.lead_nome || "", bk.lead_whatsapp || "", bk.lead_email || "", bk.data_agendamento || "", bk.hora_inicio || "", bk.hora_fim || "", bk.status || "CONFIRMADO", bk.origem || "PUBLICO"]);
        var exBkIdx = dbObj.agendaBookings.findIndex(function(b) { return b && (b.id_agendamento === bkId || (bk.protocolo && b.protocolo === bk.protocolo)); });
        if (exBkIdx >= 0) dbObj.agendaBookings[exBkIdx] = Object.assign({}, dbObj.agendaBookings[exBkIdx], bk);
        else dbObj.agendaBookings.unshift(bk);
      } else if ((act === "SAVE_LANDING_PAGE" || act === "UPSERT_LANDING_PAGE" || act === "SAVE_LP") && env.landingPage) {
        var lpCand = normalizeLandingPageModel(env.landingPage);
        if (!lpCand.id) lpCand.id = "lp_" + new Date().getTime();
        var lpKey = String(lpCand.id || lpCand.slug || "").trim().toLowerCase();
        if (lpKey) {
          var prevCand = lpUpsertMap[lpKey];
          var prevTs = prevCand ? new Date(prevCand.updatedAt || prevCand.updated_at || 0).getTime() : 0;
          var curTs = new Date(lpCand.updatedAt || lpCand.updated_at || env.receivedAt || 0).getTime();
          if (!prevCand || curTs >= prevTs) {
            lpUpsertMap[lpKey] = lpCand;
          }
        }
      }

      if (reqId) {
        seenReq[reqId] = true;
        dbObj.processedRequestIds.push(reqId);
      }
      processedFiles.push(f);
    } catch (eFile) {
      errorCount++;
      moveFileToFolderSafe(f, folders.errors, folders.inbox);
    }
  }

  // Escrita em LOTE no Google Sheets (1 chamada setValues por aba!)
  appendRowsBatchFast(spreadsheet, "leadtest", ["Data / Hora", "ID Lead", "Landing Page (Título)", "ID Landing Page", "Nome", "WhatsApp", "E-mail", "Empresa", "Origem", "UTM Source", "UTM Medium", "UTM Campaign", "Respostas / Quiz", "Status"], lpTestRows);
  appendRowsBatchFast(spreadsheet, "Leads_LandingPages", ["Data / Hora", "ID Lead", "Landing Page (Título)", "ID Landing Page", "Nome", "WhatsApp", "E-mail", "Empresa", "Origem", "UTM Source", "UTM Medium", "UTM Campaign", "Respostas / Quiz", "Status"], lpRows);
  appendRowsBatchFast(spreadsheet, "Leads", ["ID", "Nome", "Empresa", "Email", "WhatsApp", "Valor", "Fase / Etapa", "Responsável", "Temperatura", "Origem", "Score", "Tags", "Data Cadastro", "Última Interação", "ID Pipeline", "Data Movimentação"], mainLeadRows);
  appendRowsBatchFast(spreadsheet, "Respostas_Gerais", ["Data / Hora", "ID Resposta", "Pesquisa (Nome)", "ID Pesquisa", "Nome Participante", "WhatsApp", "E-mail", "Empresa", "Score", "Temperatura", "Respostas Completas"], surveyRows);
  appendRowsBatchFast(spreadsheet, "Agenda_Agendamentos", ["Data / Hora", "ID Agendamento", "Protocolo", "Evento", "Lead", "WhatsApp", "E-mail", "Data", "Início", "Fim", "Status", "Origem"], bookingRows);

  // Consolida Landing Pages únicas do Inbox no Google Sheets + database.json + CacheService
  var lpUpsertKeys = Object.keys(lpUpsertMap);
  var lpUpsertsCount = 0;
  for (var lk = 0; lk < lpUpsertKeys.length; lk++) {
    var savedLp = lpUpsertMap[lpUpsertKeys[lk]];
    try {
      if (Array.isArray(dbObj.deletedLpIds)) {
        dbObj.deletedLpIds = dbObj.deletedLpIds.filter(function(did) {
          return String(did) !== String(savedLp.id) && (!savedLp.slug || String(did) !== String(savedLp.slug));
        });
      }
      var exLpIdx = dbObj.landingPages.findIndex(function(p) {
        return p && (p.id === savedLp.id || (savedLp.slug && p.slug === savedLp.slug));
      });
      if (exLpIdx !== -1) {
        invalidateLpCache(dbObj.landingPages[exLpIdx]);
        dbObj.landingPages[exLpIdx] = mergeSingleLandingPageCandidate(savedLp, dbObj.landingPages[exLpIdx]);
        savedLp = dbObj.landingPages[exLpIdx];
      } else {
        dbObj.landingPages.unshift(savedLp);
      }
      dbObj.activePreviewPage = savedLp;
      writeLpFileToDrive(folders.data, savedLp);
      upsertSingleLandingPageInSheet(spreadsheet, savedLp);
      var linkedSurveyBatch = (savedLp.surveyId && Array.isArray(dbObj.surveys)) ? findSurveyInDb(dbObj, savedLp.surveyId) : null;
      putLpToCache(savedLp.id, savedLp, linkedSurveyBatch, dbObj.company || null);
      if (savedLp.slug) putLpToCache(savedLp.slug, savedLp, linkedSurveyBatch, dbObj.company || null);
      if (savedLp.previewToken) putLpToCache(savedLp.previewToken, savedLp, linkedSurveyBatch, dbObj.company || null);
      lpUpsertsCount++;
    } catch (eLpBatch) {}
  }

  // Mantém janela móvel das últimas 1000 chaves de idempotência
  if (dbObj.processedRequestIds.length > 1000) {
    dbObj.processedRequestIds = dbObj.processedRequestIds.slice(dbObj.processedRequestIds.length - 1000);
  }

  dbObj.revision = (Number(dbObj.revision) || 0) + 1;
  dbObj.ultimoBackup = nowIso;
  var serializedConsolidated = writeDatabaseRootObject(folders.data, dbObj);
  putToChunkedCache(serializedConsolidated, CACHE_TTL_SECONDS);

  for (var m = 0; m < processedFiles.length; m++) {
    moveFileToFolderSafe(processedFiles[m], folders.processed, folders.inbox);
  }

  // Rotação automática segura: se qualquer aba pesada atingir 50.000 linhas, arquiva em SALEAD/Arquivo_Historico/
  try {
    rotateAllHeavySheets(spreadsheet, folders, ARCHIVE_ROW_THRESHOLD);
  } catch (eRot) {}

  var remainingInbox = countFilesInFolderFast(folders.inbox, 500);
  return {
    status: "success",
    processed: processedFiles.length - skippedDuplicates,
    lpUpserts: lpUpsertsCount,
    skippedDuplicates: skippedDuplicates,
    errors: errorCount,
    remainingInbox: remainingInbox,
    revision: dbObj.revision,
    message: "Lote consolidado com sucesso! " + (processedFiles.length - skippedDuplicates) + " registro(s) processado(s) (" + lpUpsertsCount + " LP(s))."
  };
}

function consolidateInboxBatchTrigger() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    var folders = getSaleadFolders();
    var ss = getOrCreateSpreadsheet(folders.data);
    consolidateInboxBatchInternal(folders, ss, INBOX_MAX_BATCH);
  } catch (eTrig) {}
  finally {
    try { lock.releaseLock(); } catch (eRel) {}
  }
}

function setupInboxConsolidatorTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "consolidateInboxBatchTrigger") {
      return { alreadyExists: true, created: false };
    }
  }
  ScriptApp.newTrigger("consolidateInboxBatchTrigger").timeBased().everyMinutes(1).create();
  return { alreadyExists: false, created: true };
}

function saveIntegrationsStoreToDrive(folder, ss, storeObj) {
  var fileName = "integrations_store.json";
  var content = JSON.stringify(storeObj || { systems: [], logs: [] });
  var files = folder.getFilesByName(fileName);
  if (files.hasNext()) {
    files.next().setContent(content);
  } else {
    folder.createFile(fileName, content, MimeType.PLAIN_TEXT);
  }
  if (ss && storeObj && Array.isArray(storeObj.systems)) {
    var shInt = getOrCreateSheet(ss, "Integracoes_Externas", [
      "ID", "Nome", "Slug", "Ativo", "Webhook URL", "Eventos", "Total Envios", "Total Erros", "Atualizado Em"
    ]);
    var intRows = storeObj.systems.map(function(s) {
      return [
        s.id || "", s.name || "", s.slug || "", s.enabled ? "Sim" : "Não",
        s.webhookUrl || "", Array.isArray(s.events) ? s.events.join(", ") : "",
        Number(s.totalDeliveries || 0), Number(s.totalErrors || 0), s.updatedAt || new Date().toISOString()
      ];
    });
    writeRowsToSheet(shInt, intRows);
  }
}

function readIntegrationsStoreFromDrive(folder) {
  var files = folder.getFilesByName("integrations_store.json");
  if (!files.hasNext()) return { systems: [], leadsSnapshot: [], inboundInbox: [], logs: [] };
  try {
    return JSON.parse(files.next().getBlob().getDataAsString("UTF-8"));
  } catch (eIntR) {
    return { systems: [], leadsSnapshot: [], inboundInbox: [], logs: [] };
  }
}

function parseHoursSinceGas(rawStr, fallbackIso) {
  function tryOne(val) {
    if (!val) return null;
    var t = String(val).trim();
    if (!t) return null;
    var low = t.toLowerCase();
    if (low === "agora" || low === "agora mesmo" || low === "hoje") return 0;
    var hm = low.match(/^(\\d+)\\s*(h|hr|hora|horas)\\b/);
    if (hm) return parseInt(hm[1], 10);
    var dm = low.match(/^(\\d+)\\s*(d|dia|dias)\\b/);
    if (dm) return parseInt(dm[1], 10) * 24;
    if (/^\\d{4}-\\d{2}-\\d{2}/.test(t)) {
      var ms = Date.parse(t);
      if (!isNaN(ms)) return Math.max(0, (Date.now() - ms) / 3600000);
    }
    return null;
  }
  var r = tryOne(rawStr);
  return r !== null ? r : tryOne(fallbackIso);
}

function runServerSlaAutomationsTrigger() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    var folders = getSaleadFolders();
    var ss = getOrCreateSpreadsheet(folders.data);
    var db = readDatabaseRootRaw(folders.data) || {};
    var leads = Array.isArray(db.leads) ? db.leads : [];
    var tasks = Array.isArray(db.tasks) ? db.tasks : [];
    var logs = Array.isArray(db.automationLogs) ? db.automationLogs : [];
    var existingAlertKeys = {};
    logs.forEach(function(lg) {
      if (lg && lg.targetId && String(lg.action || "").indexOf("SLA") !== -1) {
        existingAlertKeys[String(lg.targetId) + ":" + String(lg.timestamp || "").slice(0, 10)] = true;
      }
    });

    var todayStr = new Date().toISOString().slice(0, 10);
    var createdTasks = 0;
    var nowIso = new Date().toISOString();

    for (var i = 0; i < leads.length; i++) {
      var l = leads[i];
      if (!l || !l.id) continue;
      var stLow = String(l.stage || "").toLowerCase();
      if (stLow === "ganho" || stLow === "perdido" || stLow === "desqualificado") continue;
      var hrs = parseHoursSinceGas(l.lastInteraction, l.dataMovimentacao || l.createdAt);
      if (hrs === null || hrs < 48) continue;
      var alertKey = String(l.id) + ":" + todayStr;
      if (existingAlertKeys[alertKey]) continue;

      var newTask = {
        id: "tsk_sla_" + Date.now() + "_" + i,
        title: "SLA Crítico (" + Math.floor(hrs) + "h): retornar contato",
        lead: l.company || l.name || "Lead",
        owners: [l.owner || "Admin"],
        due: todayStr,
        priority: hrs >= 72 ? "urgente" : "alta",
        done: false,
        createdAt: nowIso
      };
      tasks.unshift(newTask);
      logs.unshift({
        id: "log_sla_" + Date.now() + "_" + i,
        automationId: 9999,
        timestamp: nowIso,
        targetId: String(l.id),
        targetName: l.company || l.name || "Lead",
        action: "SLA Server-Side: tarefa criada (" + Math.floor(hrs) + "h sem contato)",
        result: "sucesso",
        durationMs: 1
      });
      createdTasks++;
      if (createdTasks >= 20) break;
    }

    if (createdTasks > 0) {
      db.tasks = tasks;
      db.automationLogs = logs.slice(0, 500);
      db.revision = (Number(db.revision) || 0) + 1;
      db.ultimoBackup = nowIso;
      invalidateDatabaseCache();
      putToChunkedCache(writeDatabaseRootObject(folders.data, db), CACHE_TTL_SECONDS);
      var currentYear = new Date().getFullYear();
      var shTk = getOrCreateSheet(ss, "Tarefas_" + currentYear, ["ID", "Título", "Lead Relacionado", "Responsáveis", "Prazo", "Prioridade", "Concluído", "Data Criação"]);
      writeRowsToSheet(shTk, db.tasks.map(function(t) {
        return [t.id || "", t.title || "", t.lead || "", Array.isArray(t.owners) ? t.owners.join(", ") : (t.owners || ""), t.due || "", t.priority || "media", t.done ? "Sim" : "Não", t.createdAt || ""];
      }));
      var shAl = getOrCreateSheet(ss, "Logs_Automacao", ["ID", "Data / Hora", "ID Automação", "Target ID", "Target Nome", "Ação", "Resultado", "Duração (ms)", "Erro"]);
      writeRowsToSheet(shAl, db.automationLogs.slice(0, 500).map(function(lg) {
        return [lg.id || "", lg.timestamp || "", Number(lg.automationId || 0), lg.targetId || "", lg.targetName || "", lg.action || "", lg.result || "sucesso", Number(lg.durationMs || 0), lg.error || ""];
      }));
    }
  } catch (eSlaT) {}
  finally {
    try { lock.releaseLock(); } catch (eRelS) {}
  }
}

function setupSlaAutomationTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "runServerSlaAutomationsTrigger") {
      return { alreadyExists: true, created: false };
    }
  }
  ScriptApp.newTrigger("runServerSlaAutomationsTrigger").timeBased().everyMinutes(15).create();
  return { alreadyExists: false, created: true };
}

function runDailyBackup() {
  try {
    var folders = getSaleadFolders();
    var folder = folders.data;
    var backupFolder = folders.backup;
    var ss = getOrCreateSpreadsheet(folder);
    var timestamp = formatDate(new Date());

    DriveApp.getFileById(ss.getId()).makeCopy("BACKUP_SHEETS_" + timestamp, backupFolder);
    var files = folder.getFilesByName(ROOT_FILE_NAME);
    if (files.hasNext()) {
      files.next().makeCopy("BACKUP_JSON_" + timestamp + ".json", backupFolder);
    }
  } catch (e) {}
}

function getOrCreateFolder(folderName, parentFolder) {
  var target = parentFolder ? parentFolder : DriveApp;
  var folders = target.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return parentFolder ? parentFolder.createFolder(folderName) : DriveApp.createFolder(folderName);
}

function jsonResponse(obj, statusCode) {
  var isErr = obj && (obj.status === "error" || obj.status === "unauthorized");
  var isBusy = obj && obj.status === "busy";
  var code = statusCode || (obj && obj.statusCode ? obj.statusCode : (isBusy ? 429 : (isErr ? 400 : 200)));
  var response = Object.assign({
    success: !isErr && !isBusy,
    status: isErr ? (obj.status || "error") : (isBusy ? "busy" : "success"),
    statusCode: code,
    timestamp: new Date().toISOString()
  }, obj);
  return ContentService.createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatDate(date) {
  var pad = function(n) { return n < 10 ? "0" + n : n; };
  return pad(date.getDate()) + "-" + pad(date.getMonth() + 1) + "-" + date.getFullYear() + "-" + pad(date.getHours()) + ":" + pad(date.getMinutes());
}
`;
