import dbus
import sys

def control_media():
    if len(sys.argv) < 2:
        return
    cmd = sys.argv[1]
    
    try:
        session_bus = dbus.SessionBus()
        players = [name for name in session_bus.list_names() if name.startswith('org.mpris.MediaPlayer2.')]
        if not players:
            return
        
        active_player = players[0]
        for p in players:
            player_obj = session_bus.get_object(p, '/org/mpris/MediaPlayer2')
            props = dbus.Interface(player_obj, 'org.freedesktop.DBus.Properties')
            status = props.Get('org.mpris.MediaPlayer2.Player', 'PlaybackStatus')
            if status == 'Playing':
                active_player = p
                break
                
        player_obj = session_bus.get_object(active_player, '/org/mpris/MediaPlayer2')
        iface = dbus.Interface(player_obj, 'org.mpris.MediaPlayer2.Player')
        
        if cmd == 'Next':
            iface.Next()
        elif cmd == 'Previous':
            iface.Previous()
        elif cmd == 'PlayPause':
            iface.PlayPause()
        elif cmd.startswith('Seek:'):
            sec = float(cmd.split(':')[1])
            props = dbus.Interface(player_obj, 'org.freedesktop.DBus.Properties')
            metadata = props.Get('org.mpris.MediaPlayer2.Player', 'Metadata')
            track_id = metadata.get('mpris:trackid', '/org/mpris/MediaPlayer2/TrackList/NoTrack')
            iface.SetPosition(track_id, dbus.Int64(int(sec * 1000000)))
    except Exception:
        pass

if __name__ == '__main__':
    control_media()
