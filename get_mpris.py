import dbus
import json

def get_media_info():
    try:
        session_bus = dbus.SessionBus()
        players = []
        for name in session_bus.list_names():
            if name.startswith('org.mpris.MediaPlayer2.'):
                players.append(name)
        
        if not players:
            return None
        
        # Pick the first player, or find one that is playing
        active_player = players[0]
        for p in players:
            player_obj = session_bus.get_object(p, '/org/mpris/MediaPlayer2')
            props = dbus.Interface(player_obj, 'org.freedesktop.DBus.Properties')
            status = props.Get('org.mpris.MediaPlayer2.Player', 'PlaybackStatus')
            if status == 'Playing':
                active_player = p
                break
                
        player_obj = session_bus.get_object(active_player, '/org/mpris/MediaPlayer2')
        props = dbus.Interface(player_obj, 'org.freedesktop.DBus.Properties')
        status = props.Get('org.mpris.MediaPlayer2.Player', 'PlaybackStatus')
        metadata = props.Get('org.mpris.MediaPlayer2.Player', 'Metadata')
        
        title = metadata.get('xesam:title', 'Unknown Title')
        artist = metadata.get('xesam:artist', ['Unknown Artist'])
        if isinstance(artist, dbus.Array):
            artist = ', '.join([str(a) for a in artist])
        else:
            artist = str(artist)
            
        art_url = str(metadata.get('mpris:artUrl', ''))
        
        position_us = 0
        try:
            position_us = props.Get('org.mpris.MediaPlayer2.Player', 'Position')
        except Exception:
            pass

        length_us = metadata.get('mpris:length', 0)

        return {
            'status': str(status),
            'title': str(title),
            'artist': str(artist),
            'artUrl': art_url,
            'position': int(position_us / 1000000) if position_us else 0,
            'length': int(length_us / 1000000) if length_us else 0
        }
    except Exception as e:
        return None

info = get_media_info()
if info:
    print(json.dumps(info))
