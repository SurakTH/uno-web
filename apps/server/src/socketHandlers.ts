import type { Server, Socket } from 'socket.io';
import type { ActionResponse, ClientToServerEvents, ServerToClientEvents } from '@uno/shared';
import type { RoomManager } from './roomManager.js';

type IOServer = Server<ClientToServerEvents, ServerToClientEvents>;
type IOSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

function wrap<T = void>(
  cb: ((res: ActionResponse<T>) => void) | undefined,
  fn: () => Promise<T>,
): void {
  fn()
    .then((data) => {
      cb?.({ ok: true, data });
    })
    .catch((err: unknown) => {
      cb?.({ ok: false, error: (err as Error).message || 'Action failed' });
    });
}

export function attachSocketHandlers(_io: IOServer, manager: RoomManager, socket: IOSocket): void {
  socket.on('room:create', (payload, cb) => {
    wrap(cb, async () => {
      const code = await manager.createRoom(
        socket,
        payload?.rules,
        payload?.isPublic ?? true,
        payload?.name,
        payload?.password,
      );
      return { code };
    });
  });

  socket.on('room:quick_play', (cb) => {
    wrap(cb, async () => {
      const code = await manager.quickPlay(socket);
      return { code };
    });
  });

  socket.on('room:join', (payload, cb) => {
    wrap(cb, async () => {
      const code = await manager.joinRoom(
        socket,
        payload.code,
        payload.password,
        payload.inviteToken,
      );
      return { code };
    });
  });

  socket.on('room:nudge', (payload, cb) => {
    wrap(cb, () => manager.nudgePlayer(socket, payload.targetPlayerId));
  });

  socket.on('room:leave', (cb) => {
    wrap(cb, () => manager.leaveCurrentRoom(socket));
  });

  socket.on('room:update_rules', (payload, cb) => {
    wrap(cb, () => manager.updateRules(socket, payload.rules));
  });

  socket.on('room:update_visibility', (payload, cb) => {
    wrap(cb, () => manager.updateVisibility(socket, payload.isPublic));
  });

  socket.on('room:update_name', (payload, cb) => {
    wrap(cb, () => manager.updateRoomName(socket, payload.name));
  });

  socket.on('room:shuffle_seats', (cb) => {
    wrap(cb, () => manager.shuffleSeats(socket));
  });

  socket.on('room:transfer_host', (payload, cb) => {
    wrap(cb, () => manager.transferHost(socket, payload.targetPlayerId));
  });

  socket.on('room:add_bot', (payload, cb) => {
    wrap(cb, () => manager.addBot(socket, payload.difficulty));
  });

  socket.on('room:update_bot_difficulty', (payload, cb) => {
    wrap(cb, () => manager.updateBotDifficulty(socket, payload.targetPlayerId, payload.difficulty));
  });

  socket.on('room:remove_player', (payload, cb) => {
    wrap(cb, () => manager.removePlayer(socket, payload.targetPlayerId));
  });

  socket.on('room:start', (payloadOrCb, maybeCb) => {
    const cb = typeof payloadOrCb === 'function' ? payloadOrCb : maybeCb;
    const force = typeof payloadOrCb === 'object' && payloadOrCb !== null ? Boolean(payloadOrCb.force) : false;
    wrap(cb, () => manager.startGame(socket, force));
  });

  socket.on('room:toggle_ready', (cb) => {
    wrap(cb, () => manager.toggleReady(socket));
  });

  socket.on('room:update_password', (payload, cb) => {
    wrap(cb, () => manager.updatePassword(socket, payload.password));
  });

  socket.on('room:rematch', (cb) => {
    wrap(cb, () => manager.rematch(socket));
  });

  socket.on('room:return_lobby', (cb) => {
    wrap(cb, () => manager.returnToLobby(socket));
  });

  socket.on('room:toggle_pause', (cb) => {
    wrap(cb, () => manager.togglePause(socket));
  });

  socket.on('room:end_game', (cb) => {
    wrap(cb, () => manager.endGameByHost(socket));
  });

  socket.on('room:close', (cb) => {
    wrap(cb, () => manager.closeRoomByHost(socket));
  });

  socket.on('room:kick_midgame', (payload, cb) => {
    wrap(cb, () => manager.kickMidGame(socket, payload.targetPlayerId));
  });

  socket.on('spectator:queue_next', (payload, cb) => {
    wrap(cb, () => manager.toggleSpectatorQueue(socket, payload.wantsToJoin));
  });

  socket.on('spectator:cheer', (payload, cb) => {
    wrap(cb, () => manager.cheerPlayer(socket, payload.targetPlayerId));
  });

  socket.on('spectator:predict', (payload, cb) => {
    wrap(cb, () => manager.spectatorPredict(socket, payload.targetPlayerId));
  });

  socket.on('game:play_card', (payload, cb) => {
    wrap(cb, () => manager.playCardAction(socket, payload.cardId, payload.chosenColor));
  });

  socket.on('game:play_cards', (payload, cb) => {
    wrap(cb, () => manager.playCardsAction(socket, payload.cardIds, payload.chosenColor));
  });

  socket.on('game:jump_in', (payload, cb) => {
    wrap(cb, () => manager.jumpInAction(socket, payload.cardId));
  });

  socket.on('game:toggle_autoplay', (payload, cb) => {
    wrap(cb, () => manager.toggleAutoPlayAction(socket, payload.enabled));
  });

  socket.on('game:draw_card', (cb) => {
    wrap(cb, () => manager.drawCardAction(socket));
  });

  socket.on('game:pass_turn', (cb) => {
    wrap(cb, () => manager.passTurnAction(socket));
  });

  socket.on('game:choose_color', (payload, cb) => {
    wrap(cb, () => manager.chooseColorAction(socket, payload.color));
  });

  socket.on('game:choose_swap', (payload, cb) => {
    wrap(cb, () => manager.chooseSwapAction(socket, payload.targetPlayerId));
  });

  socket.on('game:choose_target4', (payload, cb) => {
    wrap(cb, () => manager.chooseTarget4Action(socket, payload.color, payload.targetPlayerId));
  });

  socket.on('game:wild4_response', (payload, cb) => {
    wrap(cb, () => manager.respondWild4Action(socket, payload.action));
  });

  socket.on('game:call_uno', (cb) => {
    wrap(cb, () => manager.callUnoAction(socket));
  });

  socket.on('game:catch_uno', (payload, cb) => {
    wrap(cb, () => manager.catchUnoAction(socket, payload.targetPlayerId));
  });

  socket.on('chat:send', (payload, cb) => {
    wrap(cb, () => manager.sendChat(socket, payload.text));
  });

  socket.on('emote:send', (payload, cb) => {
    wrap(cb, () => manager.sendEmote(socket, payload.emoji));
  });

  socket.on('taunt:send', (payload, cb) => {
    wrap(cb, () => manager.sendTaunt(socket, payload.phraseKey));
  });

  socket.on('soundboard:send', (payload, cb) => {
    wrap(cb, () => manager.sendSoundboard(socket, payload.sound));
  });

  socket.on('disconnect', () => {
    void manager.handleDisconnect(socket);
  });
}
